import { StationMode } from '@chidock/shared';
import { FIXTURE_NOW, LOOP } from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import { createStationService } from '../../src/services/stationService.js';
import {
  InMemoryStationRepository,
  SNAPSHOT_AGE_SECONDS,
  UUID_STATION_ID,
  captureLogger,
  testSnapshot,
} from '../helpers.js';

const { log } = captureLogger();

function service(snapshot = testSnapshot()) {
  return createStationService({
    stationRepository: new InMemoryStationRepository(snapshot),
    now: () => FIXTURE_NOW,
  });
}

const nearby = (mode: StationMode, min: number) =>
  service().findNearby({ ...LOOP, mode, min, limit: 5 }, log);

describe('findNearby', () => {
  it('returns usable pickup stations at the threshold, nearest first, with snapshot meta', async () => {
    const result = await nearby(StationMode.Pickup, 2);
    expect(result.stations.map((s) => s.id)).toEqual(['1001', UUID_STATION_ID, '1003', '1007']);
    expect(result.stations.map((s) => s.distanceMeters)).toEqual([100, 250, 500, 900]);
    expect(result.stations.every((s) => s.meetsThreshold === true)).toBe(true);
    expect(result.snapshot).toEqual({
      fetchedAt: testSnapshot().fetchedAt.toISOString(),
      ageSeconds: SNAPSHOT_AGE_SECONDS,
      stale: false,
    });
  });

  it('counts open docks for dropoff', async () => {
    const result = await nearby(StationMode.Dropoff, 4);
    expect(result.stations.map((s) => s.id)).toEqual([UUID_STATION_ID, '1007']);
  });
});

describe('getStation', () => {
  it('omits threshold and distance fields when no mode is given', async () => {
    const result = await service().getStation('1001', { min: 2 }, log);
    expect(result.station).toMatchObject({ id: '1001', bikes: 6, docks: 3 });
    expect(result.station).not.toHaveProperty('meetsThreshold');
    expect(result.station).not.toHaveProperty('distanceMeters');
    expect(result.snapshot.ageSeconds).toBe(SNAPSHOT_AGE_SECONDS);
  });

  it('evaluates the threshold when a mode is given', async () => {
    const lookup = (min: number) =>
      service().getStation('1001', { mode: StationMode.Dropoff, min }, log);
    expect((await lookup(2)).station.meetsThreshold).toBe(true);
    expect((await lookup(4)).station.meetsThreshold).toBe(false);
  });

  it('rejects an unknown id with 404 STATION_NOT_FOUND', async () => {
    const error = await service()
      .getStation('9999', { min: 2 }, log)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 404, code: ErrorCode.StationNotFound });
  });
});

describe('snapshot availability', () => {
  it('rejects with 503 SNAPSHOT_UNAVAILABLE when there is no snapshot', async () => {
    const error = await createStationService({
      stationRepository: new InMemoryStationRepository(null),
      now: () => FIXTURE_NOW,
    })
      .findNearby({ ...LOOP, mode: StationMode.Pickup, min: 2, limit: 5 }, log)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 503, code: ErrorCode.SnapshotUnavailable });
  });
});
