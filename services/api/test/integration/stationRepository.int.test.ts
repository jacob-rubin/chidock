import {
  SelectionWarning,
  StationMode,
  chooseSelection,
  type CompactStation,
  type LatLng,
  type Snapshot,
} from '@chidock/shared';
import {
  FIXTURE_NOW,
  LOOP,
  createTestDatabase,
  makeSnapshot,
  makeStation,
  offsetMeters,
  type TestDatabase,
} from '@chidock/shared/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PostgresStationRepository } from '../../src/stations/repository.js';
import { UUID_STATION_ID as U, testSnapshot } from '../helpers.js';

interface SelectionCase {
  name: string;
  point: LatLng;
  mode: StationMode;
  inServiceArea: boolean;
  selection: [string, SelectionWarning | null];
  nearby: Array<[string, number]>;
}

const NORTH_EAST = offsetMeters(LOOP, 350, 200);
const SOUTH_WEST = offsetMeters(LOOP, -700, -300);
const FAR_NORTH = offsetMeters(LOOP, 3000, 0);

// Recorded from the haversine selectStation, nearbyStations, and checkServiceArea that SQL replaced.
const SELECTION_CASES: SelectionCase[] = [
  {
    name: 'Loop pickup',
    point: LOOP,
    mode: StationMode.Pickup,
    inServiceArea: true,
    selection: ['1001', null],
    nearby: [
      ['1001', 100],
      [U, 250],
      ['1003', 500],
      ['1007', 900],
    ],
  },
  {
    name: 'Loop dropoff',
    point: LOOP,
    mode: StationMode.Dropoff,
    inServiceArea: true,
    selection: ['1001', null],
    nearby: [
      ['1001', 100],
      [U, 250],
      ['1007', 900],
    ],
  },
  {
    name: 'northeast pickup',
    point: NORTH_EAST,
    mode: StationMode.Pickup,
    inServiceArea: true,
    selection: ['1001', null],
    nearby: [
      ['1001', 320.2],
      [U, 353.6],
      ['1007', 585.2],
      ['1003', 873.2],
    ],
  },
  {
    name: 'northeast dropoff',
    point: NORTH_EAST,
    mode: StationMode.Dropoff,
    inServiceArea: true,
    selection: ['1001', null],
    nearby: [
      ['1001', 320.2],
      [U, 353.6],
      ['1007', 585.2],
    ],
  },
  {
    name: 'southwest pickup',
    point: SOUTH_WEST,
    mode: StationMode.Pickup,
    inServiceArea: true,
    selection: ['1003', null],
    nearby: [
      ['1003', 360.6],
      ['1001', 854.4],
      [U, 890.2],
      ['1007', 1627.9],
    ],
  },
  {
    name: 'southwest dropoff',
    point: SOUTH_WEST,
    mode: StationMode.Dropoff,
    inServiceArea: true,
    selection: ['1003', SelectionWarning.LowAvailabilityDropoff],
    nearby: [
      ['1001', 854.4],
      [U, 890.2],
      ['1007', 1627.9],
    ],
  },
  {
    name: 'far north pickup',
    point: FAR_NORTH,
    mode: StationMode.Pickup,
    inServiceArea: false,
    selection: ['1007', SelectionWarning.FarPickup],
    nearby: [
      ['1007', 2100],
      ['1001', 2900],
      [U, 3010.4],
      ['1003', 3500],
    ],
  },
  {
    name: 'far north dropoff',
    point: FAR_NORTH,
    mode: StationMode.Dropoff,
    inServiceArea: false,
    selection: ['1007', SelectionWarning.FarDropoff],
    nearby: [
      ['1007', 2100],
      ['1001', 2900],
      [U, 3010.4],
    ],
  },
];

let database: TestDatabase;
let admin: pg.Pool;
let repository: PostgresStationRepository;
let apiPool: pg.Pool;

async function load(snapshot: Snapshot): Promise<void> {
  await admin.query('TRUNCATE snapshots');
  if (snapshot.stations.length === 0) return;
  const rows = snapshot.stations.map((station) => ({
    ...station,
    lastReported: new Date(station.lastReported * 1000).toISOString(),
  }));
  await admin.query(
    `INSERT INTO snapshots (
       station_id, name, location, capacity, bikes, ebikes, docks,
       is_renting, is_returning, last_reported, fetched_at
     )
     SELECT id, name, ST_MakePoint(lng, lat)::geography, capacity, bikes, ebikes, docks,
       renting, "returning", "lastReported"::timestamptz, $2
     FROM jsonb_to_recordset($1::jsonb) AS rows(
       id text, name text, lng double precision, lat double precision, capacity integer,
       bikes integer, ebikes integer, docks integer, renting boolean, "returning" boolean,
       "lastReported" text
     )`,
    [JSON.stringify(rows), snapshot.fetchedAt],
  );
}

beforeAll(async () => {
  database = await createTestDatabase();
  admin = new pg.Pool({ connectionString: database.adminUrl });
  apiPool = new pg.Pool({ connectionString: database.apiUrl, max: 1 });
  repository = new PostgresStationRepository(apiPool);
});

afterAll(async () => {
  await Promise.all([admin?.end(), apiPool?.end()]);
  await database?.drop();
});

describe('PostgresStationRepository', () => {
  it.each(SELECTION_CASES)('matches the recorded selection for $name', async (expected) => {
    await load(testSnapshot());
    const query = {
      point: expected.point,
      mode: expected.mode,
      min: 2,
      limit: 10,
      now: FIXTURE_NOW,
    };
    const nearby = (await repository.nearby(query)).stations;
    expect(nearby.map((row) => row.station.id)).toEqual(expected.nearby.map(([id]) => id));
    nearby.forEach((row, index) => {
      const meters = expected.nearby[index]![1];
      expect(Math.abs(row.distanceMeters - meters)).toBeLessThanOrEqual(meters * 0.005);
    });
    await repository.read(async (reader) => {
      const selection = chooseSelection(expected.mode, await reader.selectionCandidates(query));
      expect([selection?.station.id, selection?.warning]).toEqual(expected.selection);
      expect(await reader.inServiceArea(expected.point)).toBe(expected.inServiceArea);
    });
  });

  it('reads only the newest fetch, including by ID and service area', async () => {
    await load(makeSnapshot([makeStation({ id: 'old' })], new Date('2026-12-10T11:00:00Z')));
    await admin.query(
      `INSERT INTO snapshots SELECT 'new', 'New', location, capacity, bikes, ebikes, docks,
         is_renting, is_returning, last_reported, '2026-12-10T12:00:00Z' FROM snapshots WHERE station_id = 'old'`,
    );
    const fetchedAt = new Date('2026-12-10T12:00:00Z');
    expect(await repository.byId('old')).toEqual({ station: null, fetchedAt });
    expect(await repository.byId('new')).toMatchObject({ station: { id: 'new' }, fetchedAt });
    const query = { point: LOOP, mode: StationMode.Pickup, min: 0, limit: 10 };
    const nearby = await repository.nearby({ ...query, now: FIXTURE_NOW });
    expect(nearby.fetchedAt).toEqual(fetchedAt);
    expect(nearby.stations.map((row) => row.station.id)).toEqual(['new']);
    await repository.read(async (reader, readAt) => {
      expect(readAt).toEqual(fetchedAt);
      expect(await reader.inServiceArea(LOOP)).toBe(true);
      expect(await reader.inServiceArea(offsetMeters(LOOP, 3000, 0))).toBe(false);
    });
  });

  it('returns the low-availability candidate even when a qualifying station is near', async () => {
    await load(testSnapshot());
    const query = { point: LOOP, mode: StationMode.Dropoff, min: 2, now: FIXTURE_NOW };
    const candidates = await repository.read((reader) => reader.selectionCandidates(query));
    expect(candidates.nearest?.station.id).toBe('1001');
    expect(candidates.nearest!.distanceMeters).toBeLessThan(400);
    expect(candidates.lowAvailability?.station.id).toBe(U);
  });

  it('enforces freshness and breaks distance ties by station ID', async () => {
    const cutoff = Math.floor(FIXTURE_NOW.getTime() / 1000) - 3600;
    const fresh = makeStation({ id: 'b', lastReported: cutoff, ...offsetMeters(LOOP, 100, 0) });
    const stations: CompactStation[] = [
      fresh,
      { ...fresh, id: 'a' },
      { ...fresh, id: 'stale', lastReported: cutoff - 1 },
    ];
    await load(makeSnapshot(stations, FIXTURE_NOW));
    const query = {
      point: LOOP,
      mode: StationMode.Pickup,
      min: 2,
      limit: 10,
      now: new Date(FIXTURE_NOW.getTime() + 500),
    };
    const { stations: rows } = await repository.nearby(query);
    expect(rows.map((row) => row.station.id)).toEqual(['a', 'b']);
    const candidates = await repository.read((reader) => reader.selectionCandidates(query));
    expect(candidates.nearest?.station.id).toBe('a');
  });

  it('returns working empty stations for min 0 and skips closed ones', async () => {
    await load(
      makeSnapshot([
        makeStation({ id: 'empty', bikes: 0, ...offsetMeters(LOOP, 100, 0) }),
        makeStation({ id: 'closed', bikes: 0, renting: false, ...offsetMeters(LOOP, 50, 0) }),
      ]),
    );
    const { stations: rows } = await repository.nearby({
      point: LOOP,
      mode: StationMode.Pickup,
      min: 0,
      limit: 10,
      now: FIXTURE_NOW,
    });
    expect(rows.map((row) => row.station.id)).toEqual(['empty']);
  });

  it('ranks and limits nearby results by the same distance it returns', async () => {
    await load(
      makeSnapshot([
        makeStation({ id: 'east', ...offsetMeters(LOOP, 0, 1000) }),
        makeStation({ id: 'north', ...offsetMeters(LOOP, 1001, 0) }),
      ]),
    );
    const query = { point: LOOP, mode: StationMode.Pickup, min: 2, limit: 2, now: FIXTURE_NOW };
    const { stations: rows } = await repository.nearby(query);
    expect(rows.map((row) => row.station.id)).toEqual(['north', 'east']);
    expect(rows[0]!.distanceMeters).toBeLessThan(rows[1]!.distanceMeters);
    expect((await repository.nearby({ ...query, limit: 1 })).stations).toEqual(rows.slice(0, 1));
  });

  it('keeps station queries on one snapshot while refresh data changes', async () => {
    const station = makeStation({ id: 'current' });
    await load(makeSnapshot([station]));
    const query = { point: LOOP, mode: StationMode.Pickup, min: 0, now: FIXTURE_NOW };
    await repository.read(async (reader) => {
      const before = await reader.selectionCandidates(query);
      expect(before.nearest?.station.bikes).toBe(station.bikes);
      await admin.query(
        "UPDATE snapshots SET bikes = 0, fetched_at = fetched_at + interval '1 second'",
      );
      expect(await reader.selectionCandidates(query)).toEqual(before);
    });
    expect((await repository.byId(station.id)).station?.bikes).toBe(0);
  });

  it('rejects empty snapshots and API writes', async () => {
    await load(makeSnapshot([]));
    await expect(repository.read(async () => undefined)).rejects.toThrow('No current');
    await expect(repository.byId('1001')).rejects.toThrow('No current');
    const api = new pg.Pool({ connectionString: database.apiUrl });
    await expect(api.query('DELETE FROM snapshots')).rejects.toMatchObject({ code: '42501' });
    await api.end();
  });
});
