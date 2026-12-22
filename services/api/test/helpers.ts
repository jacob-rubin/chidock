import { Writable } from 'node:stream';

import {
  availableCount,
  compareIds,
  haversineMeters,
  isUsable,
  NEAR_RADIUS_METERS,
  SERVICE_AREA_RADIUS_METERS,
  type CompactStation,
  type NearbyStation,
  type Snapshot,
} from '@chidock/shared';
import {
  FIXTURE_NOW,
  FIXTURE_NOW_SECONDS,
  LOOP,
  makeSnapshot,
  makeStation,
  offsetMeters,
} from '@chidock/shared/testing';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import { vi } from 'vitest';

import type { AppCheckVerifier } from '../src/appCheck.js';
import { buildApp } from '../src/app.js';
import { loadConfig, type ApiConfig } from '../src/config.js';
import { loggerOptions } from '../src/logging.js';
import type { MapsProvider } from '../src/maps/types.js';
import {
  StationRepositoryError,
  type SelectionQuery,
  type StationReader,
  type StationRepository,
} from '../src/stations/repository.js';

export const VALID_TOKEN = 'valid-app-check-token-7f3a';
export const AUTH = { 'x-firebase-appcheck': VALID_TOKEN };

const byDistanceThenId = (a: NearbyStation, b: NearbyStation): number =>
  a.distanceMeters - b.distanceMeters || compareIds(a.station.id, b.station.id);

function nearbyInSnapshot(snapshot: Snapshot, query: SelectionQuery): NearbyStation[] {
  const nowSeconds = Math.floor(query.now.getTime() / 1000);
  return snapshot.stations
    .filter((station) => isUsable(station, query.mode, nowSeconds))
    .filter((station) => availableCount(station, query.mode) >= query.min)
    .map((station) => ({ station, distanceMeters: haversineMeters(query.point, station) }))
    .sort(byDistanceThenId);
}

/** A unit-test fixture; the PostGIS integration tests check the SQL against recorded values. */
export function readerForSnapshot(snapshot: Snapshot): StationReader {
  return {
    async selectionCandidates(query) {
      const nearest = nearbyInSnapshot(snapshot, query)[0] ?? null;
      const lowAvailability = nearbyInSnapshot(snapshot, { ...query, min: 1 })
        .filter((candidate) => candidate.distanceMeters <= NEAR_RADIUS_METERS)
        .sort(
          (a, b) =>
            availableCount(b.station, query.mode) - availableCount(a.station, query.mode) ||
            byDistanceThenId(a, b),
        )[0];
      return { nearest, lowAvailability: lowAvailability ?? null };
    },
    async inServiceArea(point) {
      return snapshot.stations.some(
        (station) => haversineMeters(point, station) <= SERVICE_AREA_RADIUS_METERS,
      );
    },
  };
}

/** Every method shares one mock, so checking any of them covers all three. */
export function failingStationRepository(error: Error = new StationRepositoryError('unavailable')) {
  const fail = vi.fn(() => Promise.reject(error));
  return { read: fail, nearby: fail, byId: fail } satisfies StationRepository;
}

export class InMemoryStationRepository implements StationRepository {
  constructor(public snapshot: Snapshot | null = null) {}

  async read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T> {
    const snapshot = this.current();
    return work(readerForSnapshot(snapshot), snapshot.fetchedAt);
  }

  async nearby(query: Parameters<StationRepository['nearby']>[0]) {
    const snapshot = this.current();
    return {
      stations: nearbyInSnapshot(snapshot, query).slice(0, query.limit),
      fetchedAt: snapshot.fetchedAt,
    };
  }

  async byId(id: string) {
    const snapshot = this.current();
    return {
      station: snapshot.stations.find((station) => station.id === id) ?? null,
      fetchedAt: snapshot.fetchedAt,
    };
  }

  private current(): Snapshot {
    if (!this.snapshot) throw new StationRepositoryError('No current station snapshot');
    return this.snapshot;
  }
}

export class StaticAppCheckVerifier implements AppCheckVerifier {
  readonly verified: string[] = [];

  constructor(private readonly validTokens: string[]) {}

  verify(token: string): Promise<boolean> {
    this.verified.push(token);
    return Promise.resolve(this.validTokens.includes(token));
  }
}

export const UUID_STATION_ID = 'a3b81c4e-5d2f-4e6a-9b7c-1d2e3f4a5b6c';

function stationAt(id: string, north: number, east: number, overrides: Partial<CompactStation>) {
  return makeStation({
    id,
    name: `Station ${id}`,
    ...offsetMeters(LOOP, north, east),
    ...overrides,
  });
}

/**
 * Around LOOP. With min 2, pickup order is 1001, UUID, 1003, 1007; dropoff order is 1001, UUID, 1007.
 * 1004 is closed, 1005 has not reported for over an hour, 1006 is below any threshold of 2.
 */
export function testStations(): CompactStation[] {
  return [
    stationAt('1001', 100, 0, { bikes: 6, ebikes: 2, docks: 3, capacity: 11 }),
    stationAt(UUID_STATION_ID, 0, 250, { bikes: 3, ebikes: 0, docks: 12, capacity: 15 }),
    stationAt('1003', -500, 0, { bikes: 10, ebikes: 4, docks: 1, capacity: 11 }),
    stationAt('1004', 0, -50, { bikes: 8, docks: 8, renting: false, returning: false }),
    stationAt('1005', -80, 0, { bikes: 9, docks: 9, lastReported: FIXTURE_NOW_SECONDS - 3601 }),
    stationAt('1006', 0, -150, { bikes: 1, ebikes: 0, docks: 0, capacity: 1 }),
    stationAt('1007', 900, 0, { bikes: 4, ebikes: 1, docks: 6, capacity: 10 }),
  ];
}

export const SNAPSHOT_AGE_SECONDS = 41;

export function testSnapshot(): Snapshot {
  return makeSnapshot(
    testStations(),
    new Date(FIXTURE_NOW.getTime() - SNAPSHOT_AGE_SECONDS * 1000),
  );
}

export class LogCapture extends Writable {
  readonly lines: string[] = [];

  override _write(chunk: Buffer, _encoding: string, callback: () => void): void {
    this.lines.push(...chunk.toString('utf8').split('\n').filter(Boolean));
    callback();
  }

  /** Omits log times, whose digits can look like a coordinate (02:01:41.861 contains 41.8). */
  get text(): string {
    return this.lines.join('\n').replaceAll(/"time":"\d{4}-\d\d-\d\dT[\d:.]+Z",?/g, '');
  }

  entries(): Record<string, unknown>[] {
    return this.lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  requestEntries(): Record<string, unknown>[] {
    return this.entries().filter((entry) => entry.event === 'request');
  }
}

/** A logger configured like the app's, writing to memory. */
export function captureLogger(): { log: FastifyBaseLogger; logs: LogCapture } {
  const logs = new LogCapture();
  const config = loadConfig({ APP_CHECK_ENFORCED: 'false' });
  return { log: Fastify({ logger: loggerOptions(config, logs) }).log, logs };
}

export interface TestAppOptions {
  env?: Record<string, string>;
  snapshot?: Snapshot | null;
  stationRepository?: StationRepository;
  /** Defaults to the app's cached fake provider. */
  maps?: MapsProvider;
  appCheck?: AppCheckVerifier;
  now?: () => Date;
}

export interface TestApp {
  app: FastifyInstance;
  config: ApiConfig;
  logs: LogCapture;
  appCheck: AppCheckVerifier;
}

export async function buildTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const config = loadConfig({
    GCP_PROJECT_ID: 'demo-chidock',
    APP_CHECK_ENFORCED: 'true',
    APP_VERSION: 'test-version',
    ...options.env,
  });
  const logs = new LogCapture();
  const appCheck = options.appCheck ?? new StaticAppCheckVerifier([VALID_TOKEN]);
  const stationRepository =
    options.stationRepository ??
    new InMemoryStationRepository(
      options.snapshot === undefined ? testSnapshot() : options.snapshot,
    );
  const app = await buildApp({
    config,
    stationRepository,
    maps: options.maps,
    appCheck,
    now: options.now ?? (() => FIXTURE_NOW),
    logStream: logs,
  });
  await app.ready();
  return { app, config, logs, appCheck };
}
