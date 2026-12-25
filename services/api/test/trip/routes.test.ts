import { SelectionWarning, type CompactStation } from '@chidock/shared';
import { LOOP, makeSnapshot, offsetMeters } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { withSearchCache } from '../../src/maps/searchCache.js';
import { FakeMapsProvider } from '../../src/maps/fake.js';
import { MapsUpstreamError } from '../../src/maps/types.js';
import {
  AUTH,
  buildTestApp,
  captureLogger,
  type TestApp,
  type TestAppOptions,
} from '../helpers.js';
import { DESTINATION, ORIGIN, spyMaps, station, tripStations } from './fixtures.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.app.close();
  t = undefined;
});

async function build(options: TestAppOptions = {}): Promise<TestApp> {
  t = await buildTestApp({ snapshot: makeSnapshot(tripStations()), ...options });
  return t;
}

const pair = ({ lat, lng }: { lat: number; lng: number }) => `${lat},${lng}`;

function get(url: string, headers: Record<string, string> = AUTH) {
  if (!t) throw new Error('build() first');
  return t.app.inject({ method: 'GET', url, headers });
}

function getFrom(ip: string, url: string) {
  return get(url, { ...AUTH, 'x-forwarded-for': ip });
}

const tripUrl = (from = ORIGIN, to = DESTINATION, extra = '') =>
  `/v1/trip?from=${pair(from)}&to=${pair(to)}${extra}`;

describe('GET /v1/trip', () => {
  it('returns stations, three legs, totals, and snapshot metadata', async () => {
    await build();
    const res = await get(tripUrl());
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(Object.keys(body).sort()).toEqual(
      ['dropoff', 'legs', 'outcome', 'pickup', 'snapshot', 'totals', 'warnings'].sort(),
    );
    expect(body.outcome).toBe('ok');
    expect(body.pickup).toMatchObject({ id: 'P', distanceMeters: 100, meetsThreshold: true });
    expect(body.dropoff).toMatchObject({ id: 'D', distanceMeters: 100, meetsThreshold: true });
    expect(body.legs.map((leg: { kind: string }) => leg.kind)).toEqual(['walk', 'ride', 'walk']);
    expect(body.legs[0]).toMatchObject({
      from: ORIGIN,
      steps: [
        { instruction: 'Walk to destination', distanceMeters: expect.any(Number), pathIndex: 0 },
      ],
    });
    for (const leg of body.legs) {
      expect(leg.steps).toEqual([expect.objectContaining({ pathIndex: 0 })]);
    }
    expect(body.legs[0].polyline[0]).toEqual([ORIGIN.lat, ORIGIN.lng]);
    expect(body.totals.distanceMeters).toBe(
      body.legs.reduce(
        (sum: number, leg: { distanceMeters: number }) => sum + leg.distanceMeters,
        0,
      ),
    );
    expect(body.warnings).toEqual([]);
    expect(body.snapshot).toEqual({
      fetchedAt: expect.any(String),
      ageSeconds: 0,
      stale: false,
    });
  });

  it('includes snapshot metadata in every outcome', async () => {
    await build();
    const outside = await get(tripUrl(ORIGIN, offsetMeters(DESTINATION, 1900, 0)));
    expect(outside.json()).toMatchObject({
      outcome: 'destination_outside_service_area',
      pickup: null,
      dropoff: null,
      legs: [],
      totals: { distanceMeters: 0, durationSeconds: 0 },
      snapshot: { ageSeconds: 0 },
    });
    const origin = await get(tripUrl(offsetMeters(ORIGIN, -2000, 0)));
    expect(origin.json().outcome).toBe('origin_outside_service_area');
  });

  it('suggests walking when one station serves both ends', async () => {
    await build({ snapshot: makeSnapshot([station('S', ORIGIN, 150)]) });
    const res = await get(tripUrl(ORIGIN, offsetMeters(ORIGIN, 300, 0)));
    expect(res.json()).toMatchObject({ outcome: 'walk_instead', pickup: null, dropoff: null });
    expect(res.json().legs).toHaveLength(1);
  });

  it('reports low-availability warnings with meetsThreshold false', async () => {
    const stations: CompactStation[] = [
      ...tripStations({ bikes: 1 }, { docks: 1 }),
      station('P-far', ORIGIN, 1000),
      station('D-far', DESTINATION, 1000),
    ];
    await build({ snapshot: makeSnapshot(stations) });
    const body = (await get(tripUrl())).json();
    expect(body.warnings).toEqual([
      SelectionWarning.LowAvailabilityPickup,
      SelectionWarning.LowAvailabilityDropoff,
    ]);
    expect([body.pickup.meetsThreshold, body.dropoff.meetsThreshold]).toEqual([false, false]);
  });

  it('reports far-station warnings', async () => {
    await build({
      snapshot: makeSnapshot([station('P', ORIGIN, 600), station('D', DESTINATION, -700)]),
    });
    const body = (await get(tripUrl())).json();
    expect(body.warnings).toEqual(['FAR_PICKUP', 'FAR_DROPOFF']);
  });

  it('applies minBikes and minDocks, defaulting to 2', async () => {
    await build({ snapshot: makeSnapshot(tripStations({ bikes: 2 }, { docks: 2 })) });
    expect((await get(tripUrl())).json().warnings).toEqual([]);
    const strict = (await get(tripUrl(ORIGIN, DESTINATION, '&minBikes=3&minDocks=3'))).json();
    expect(strict.warnings).toEqual(['LOW_AVAILABILITY_PICKUP', 'LOW_AVAILABILITY_DROPOFF']);
  });

  it('gives 503 NO_USABLE_STATION when no station has a bike', async () => {
    await build({ snapshot: makeSnapshot(tripStations({ bikes: 0 }, { bikes: 0 })) });
    const res = await get(tripUrl());
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('NO_USABLE_STATION');
  });

  it('gives 503 SNAPSHOT_UNAVAILABLE without a snapshot', async () => {
    await build({ snapshot: null });
    const res = await get(tripUrl());
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('SNAPSHOT_UNAVAILABLE');
  });

  it('gives 502 MAPS_UPSTREAM_ERROR and logs no coordinates when routing fails', async () => {
    const { maps, directions } = spyMaps();
    directions.mockRejectedValue(new MapsUpstreamError('Apple Maps directions request failed'));
    const { logs } = await build({ maps });
    const res = await get(tripUrl());
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('MAPS_UPSTREAM_ERROR');
    expect(logs.requestEntries()).toEqual([
      expect.objectContaining({ route: '/v1/trip', statusCode: 502 }),
    ]);
    expect(logs.text).not.toMatch(/41\.8|87\.6|from=|to=/);
  });

  it.each([
    ['from=abc', `/v1/trip?from=abc&to=${pair(DESTINATION)}`],
    ['from=91,0', `/v1/trip?from=91,0&to=${pair(DESTINATION)}`],
    ['to=0,181', `/v1/trip?from=${pair(ORIGIN)}&to=0,181`],
    ['missing to', `/v1/trip?from=${pair(ORIGIN)}`],
    ['minBikes=0', tripUrl(ORIGIN, DESTINATION, '&minBikes=0')],
    ['minDocks=21', tripUrl(ORIGIN, DESTINATION, '&minDocks=21')],
    ['minBikes=1.5', tripUrl(ORIGIN, DESTINATION, '&minBikes=1.5')],
  ])('gives 400 VALIDATION_ERROR for %s without echoing values', async (_name, url) => {
    await build();
    const res = await get(url);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.message).not.toMatch(/\d{2}/);
  });

  it('requires an App Check token', async () => {
    await build();
    const res = await get(tripUrl(), {});
    expect(res.statusCode).toBe(401);
  });
});

describe('GET /v1/places/search', () => {
  it('finds Navy Pier', async () => {
    await build();
    const res = await get('/v1/places/search?q=navy');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      places: [
        { id: 'fake-navy-pier', name: 'Navy Pier', address: null, lat: 41.8917, lng: -87.6086 },
      ],
    });
  });

  it('caps results at 5 and sorts them from near', async () => {
    const piers = Array.from({ length: 12 }, (_, i) => ({
      id: null,
      name: `Pier ${i}`,
      address: null,
      ...offsetMeters(LOOP, i * 100, 0),
    }));
    await build({ maps: new FakeMapsProvider(captureLogger().log, piers) });
    const res = await get(`/v1/places/search?q=pier&near=${pair(offsetMeters(LOOP, 1100, 0))}`);
    expect(res.json().places.map((p: { name: string }) => p.name)).toEqual(
      [11, 10, 9, 8, 7].map((i) => `Pier ${i}`),
    );
  });

  it('uses the Loop for an out-of-area search bias before caching', async () => {
    const { maps, search } = spyMaps();
    await build({ maps: withSearchCache(maps, { max: 10, ttlMs: 60_000 }) });
    await get('/v1/places/search?q=navy&near=55.68,12.57');
    await get('/v1/places/search?q=navy');
    expect(search).toHaveBeenCalledExactlyOnceWith('navy', LOOP);
  });

  it('defaults near to the Loop', async () => {
    const { maps, search } = spyMaps();
    await build({ maps });
    await get('/v1/places/search?q=%20%20navy%20');
    expect(search).toHaveBeenCalledExactlyOnceWith('navy', LOOP);
  });

  it('serves a repeated query from the cache', async () => {
    const { maps, search } = spyMaps();
    await build({ maps: withSearchCache(maps, { max: 10, ttlMs: 60_000 }) });
    expect((await get('/v1/places/search?q=Navy%20Pier')).statusCode).toBe(200);
    expect((await get('/v1/places/search?q=%20navy%20%20PIER')).json().places).toHaveLength(1);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['q=a', '/v1/places/search?q=a'],
    ['q of spaces', '/v1/places/search?q=%20%20a%20%20'],
    ['missing q', '/v1/places/search'],
    ['q too long', `/v1/places/search?q=${'x'.repeat(101)}`],
    ['bad near', '/v1/places/search?q=navy&near=north'],
    ['near out of range', '/v1/places/search?q=navy&near=0,200'],
  ])('gives 400 VALIDATION_ERROR for %s', async (_name, url) => {
    await build();
    const res = await get(url);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('gives 502 MAPS_UPSTREAM_ERROR when search fails', async () => {
    const { maps, search } = spyMaps();
    search.mockRejectedValue(new MapsUpstreamError('Apple Maps search request failed'));
    const { logs } = await build({ maps });
    const res = await get('/v1/places/search?q=navy');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('MAPS_UPSTREAM_ERROR');
    expect(logs.text).not.toMatch(/navy/i);
  });

  it('requires an App Check token', async () => {
    await build();
    expect((await get('/v1/places/search?q=navy', {})).statusCode).toBe(401);
  });

  it('limits search to 20 per minute per IP while other routes keep the 60 limit', async () => {
    await build();
    const fromIp = (url: string) => getFrom('198.51.100.9', url);
    for (let i = 0; i < 20; i += 1) {
      expect((await fromIp('/v1/places/search?q=navy')).statusCode).toBe(200);
    }
    const limited = await fromIp('/v1/places/search?q=navy');
    expect(limited.statusCode).toBe(429);
    expect(limited.json().error.code).toBe('RATE_LIMITED');
    expect(limited.headers['retry-after']).toBeDefined();

    // The 21 searches also count toward the shared limit of 60.
    const nearby = `/v1/stations/nearby?lat=${LOOP.lat}&lng=${LOOP.lng}&mode=pickup`;
    for (let i = 21; i < 60; i += 1) {
      expect((await fromIp(nearby)).statusCode).toBe(200);
    }
    expect((await fromIp(nearby)).statusCode).toBe(429);
    expect((await getFrom('198.51.100.10', '/v1/places/search?q=navy')).statusCode).toBe(200);
  });
});

describe('GET /v1/places', () => {
  it('returns the places for the given IDs and leaves out any it cannot find', async () => {
    const { logs } = await build();
    const res = await get('/v1/places?ids=fake-willis-tower,gone,fake-navy-pier');
    expect(res.statusCode).toBe(200);
    expect(res.json().places.map((p: { id: string }) => p.id)).toEqual([
      'fake-willis-tower',
      'fake-navy-pier',
    ]);
    expect(logs.requestEntries()).toEqual([
      expect.objectContaining({ route: '/v1/places', statusCode: 200 }),
    ]);
    expect(logs.text).not.toMatch(/fake-|gone|willis|navy/i);
  });

  it('asks for a repeated ID once', async () => {
    const { maps, lookup } = spyMaps();
    await build({ maps });
    await get('/v1/places?ids=fake-navy-pier,fake-navy-pier');
    expect(lookup).toHaveBeenCalledExactlyOnceWith(['fake-navy-pier']);
  });

  it.each([
    ['missing ids', '/v1/places'],
    ['an empty id', '/v1/places?ids=a,,b'],
    ['more than 5 ids', '/v1/places?ids=a,b,c,d,e,f'],
    ['an overlong id', `/v1/places?ids=${'x'.repeat(201)}`],
  ])('gives 400 VALIDATION_ERROR for %s', async (_name, url) => {
    await build();
    const res = await get(url);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('gives 502 MAPS_UPSTREAM_ERROR when the lookup fails', async () => {
    const { maps, lookup } = spyMaps();
    lookup.mockRejectedValue(new MapsUpstreamError('Apple Maps lookup request failed'));
    await build({ maps });
    const res = await get('/v1/places?ids=fake-navy-pier');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('MAPS_UPSTREAM_ERROR');
  });
});
