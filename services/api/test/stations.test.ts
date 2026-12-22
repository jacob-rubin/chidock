import { LOOP } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { StationRepositoryError } from '../src/stations/repository.js';
import {
  AUTH,
  SNAPSHOT_AGE_SECONDS,
  UUID_STATION_ID,
  buildTestApp,
  testSnapshot,
  type TestAppOptions,
} from './helpers.js';

let built: { close(): Promise<unknown> } | undefined;
afterEach(async () => {
  await built?.close();
  built = undefined;
});

async function get(url: string, options: TestAppOptions = {}) {
  const { app } = await buildTestApp(options);
  built = app;
  return app.inject({ method: 'GET', url, headers: AUTH });
}

const at = `lat=${LOOP.lat}&lng=${LOOP.lng}`;
const ids = (body: { stations: { id: string }[] }) => body.stations.map((s) => s.id);

describe('GET /v1/stations/nearby', () => {
  it('returns usable stations meeting the threshold, nearest first, with snapshot age', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=pickup`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(ids(body)).toEqual(['1001', UUID_STATION_ID, '1003', '1007']);
    expect(body.stations.map((s: { distanceMeters: number }) => s.distanceMeters)).toEqual([
      100, 250, 500, 900,
    ]);
    for (const station of body.stations) {
      expect(Number.isInteger(station.distanceMeters)).toBe(true);
      expect(station.meetsThreshold).toBe(true);
    }
    expect(body.stations[0]).toMatchObject({ bikes: 6, ebikes: 2, docks: 3, renting: true });
    expect(body.snapshot).toEqual({
      fetchedAt: testSnapshot().fetchedAt.toISOString(),
      ageSeconds: SNAPSHOT_AGE_SECONDS,
      stale: false,
    });
  });

  it('applies limit', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=pickup&limit=2`);
    expect(ids(res.json())).toEqual(['1001', UUID_STATION_ID]);
  });

  it('applies min to bikes for pickup', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=pickup&min=4`);
    expect(ids(res.json())).toEqual(['1001', '1003', '1007']);
  });

  it('uses open docks and returning for dropoff', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=dropoff`);
    expect(ids(res.json())).toEqual(['1001', UUID_STATION_ID, '1007']);
    const strict = await get(`/v1/stations/nearby?${at}&mode=dropoff&min=4`);
    expect(ids(strict.json())).toEqual([UUID_STATION_ID, '1007']);
  });

  it('returns 200 with an empty list when nothing qualifies', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=pickup&min=20`);
    expect(res.statusCode).toBe(200);
    expect(res.json().stations).toEqual([]);
  });

  it('includes empty stations that are working when min is 0', async () => {
    const res = await get(`/v1/stations/nearby?${at}&mode=dropoff&min=0`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(ids(body)).toEqual(['1001', '1006', UUID_STATION_ID, '1003', '1007']);
    expect(body.stations[1]).toMatchObject({ id: '1006', docks: 0, meetsThreshold: true });
  });

  it.each([
    ['lat out of range', 'lat=200&lng=-87.6298&mode=pickup', 'lat'],
    ['lng out of range', 'lat=41.8781&lng=-181&mode=pickup', 'lng'],
    ['missing lat', 'lng=-87.6298&mode=pickup', 'lat'],
    ['missing mode', `${at}`, 'mode'],
    ['unknown mode', `${at}&mode=walk`, 'mode'],
    ['min below 0', `${at}&mode=pickup&min=-1`, 'min'],
    ['min above 20', `${at}&mode=pickup&min=21`, 'min'],
    ['fractional min', `${at}&mode=pickup&min=2.5`, 'min'],
    ['limit above 20', `${at}&mode=pickup&limit=21`, 'limit'],
  ])('rejects %s with 400 VALIDATION_ERROR', async (_name, query, field) => {
    const res = await get(`/v1/stations/nearby?${query}`);
    expect(res.statusCode).toBe(400);
    const { error } = res.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toContain(field);
    expect(error.message).not.toMatch(/200|181|41\.87|walk|2\.5/);
  });
});

describe('GET /v1/stations/:id', () => {
  it('returns a station by numeric id with snapshot age and no threshold field', async () => {
    const res = await get('/v1/stations/1001');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.station).toMatchObject({ id: '1001', bikes: 6, docks: 3, capacity: 11 });
    expect(body.station).not.toHaveProperty('meetsThreshold');
    expect(body.station).not.toHaveProperty('distanceMeters');
    expect(body.snapshot.ageSeconds).toBe(SNAPSHOT_AGE_SECONDS);
  });

  it('returns a station by UUID id', async () => {
    const res = await get(`/v1/stations/${UUID_STATION_ID}`);
    expect(res.statusCode).toBe(200);
    expect(res.json().station.id).toBe(UUID_STATION_ID);
  });

  it('includes meetsThreshold when a mode is given, defaulting min to 2', async () => {
    expect((await get('/v1/stations/1001?mode=dropoff')).json().station.meetsThreshold).toBe(true);
    expect((await get('/v1/stations/1001?mode=dropoff&min=4')).json().station.meetsThreshold).toBe(
      false,
    );
    expect((await get('/v1/stations/1006?mode=pickup')).json().station.meetsThreshold).toBe(false);
  });

  it('still returns closed stations, which do not meet the threshold', async () => {
    const res = await get('/v1/stations/1004?mode=pickup&min=1');
    expect(res.statusCode).toBe(200);
    expect(res.json().station).toMatchObject({ renting: false, meetsThreshold: false });
  });

  it('gives 404 STATION_NOT_FOUND for an unknown id', async () => {
    const res = await get('/v1/stations/9999');
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('STATION_NOT_FOUND');
  });

  it('validates mode and min', async () => {
    expect((await get('/v1/stations/1001?mode=walk')).json().error.code).toBe('VALIDATION_ERROR');
    expect((await get('/v1/stations/1001?mode=pickup&min=0')).statusCode).toBe(400);
  });
});

describe('snapshot availability and age', () => {
  const fail = () => Promise.reject(new StationRepositoryError('unavailable'));
  const failing = { read: fail, nearby: fail, byId: fail };

  it.each([
    ['missing', { snapshot: null }],
    ['failing', { stationRepository: failing }],
  ] as const)('gives 503 SNAPSHOT_UNAVAILABLE when the snapshot is %s', async (_name, options) => {
    for (const url of [`/v1/stations/nearby?${at}&mode=pickup`, '/v1/stations/1001']) {
      const res = await get(url, options);
      expect(res.statusCode).toBe(503);
      expect(res.json().error.code).toBe('SNAPSHOT_UNAVAILABLE');
    }
  });

  it('is not stale at 600 seconds and stale at 601', async () => {
    const fetchedAt = testSnapshot().fetchedAt.getTime();
    const after = (s: number) => () => new Date(fetchedAt + s * 1000);
    const fresh = await get('/v1/stations/1001', { now: after(600) });
    expect(fresh.json().snapshot).toMatchObject({ ageSeconds: 600, stale: false });
    const stale = await get(`/v1/stations/nearby?${at}&mode=dropoff`, { now: after(601) });
    expect(stale.json().snapshot).toMatchObject({ ageSeconds: 601, stale: true });
  });
});
