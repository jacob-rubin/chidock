import { haversineMeters } from '@chidock/shared';
import { LOOP, offsetMeters } from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { MapsProviderKind } from '../../src/config.js';
import { FakeMapsProvider } from '../../src/maps/fake.js';
import { TransportType } from '../../src/maps/types.js';
import { captureLogger } from '../helpers.js';

function fake() {
  const { log, logs } = captureLogger();
  return { maps: new FakeMapsProvider(log), logs };
}

const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

describe('FakeMapsProvider.directions', () => {
  const to = offsetMeters(LOOP, 1000, 0);

  it('walks 1.3 times the straight-line distance at 1.4 m/s', async () => {
    const result = await fake().maps.directions(LOOP, to, TransportType.Walking);
    const distance = Math.round(haversineMeters(LOOP, to) * 1.3);
    expect(result).toEqual({
      distanceMeters: distance,
      durationSeconds: Math.round(distance / 1.4),
      polyline: [
        [LOOP.lat, LOOP.lng],
        [to.lat, to.lng],
      ],
      steps: [{ instruction: 'Walk to destination', distanceMeters: distance, pathIndex: 0 }],
    });
    expect(distance).toBe(1300);
  });

  it('rides at 4.5 m/s', async () => {
    const result = await fake().maps.directions(LOOP, to, TransportType.Cycling);
    expect(result.distanceMeters).toBe(1300);
    expect(result.durationSeconds).toBe(Math.round(1300 / 4.5));
    expect(result.steps).toEqual([
      { instruction: 'Ride to destination', distanceMeters: 1300, pathIndex: 0 },
    ]);
  });
});

describe('FakeMapsProvider.search', () => {
  it('matches names case-insensitively', async () => {
    const places = await fake().maps.search('NAVY', LOOP);
    expect(places).toEqual([
      { id: 'fake-navy-pier', name: 'Navy Pier', address: null, ...NAVY_PIER },
    ]);
  });

  it('sorts by distance from near and returns at most 5', async () => {
    const near = { lat: 41.9742, lng: -87.9073 };
    const places = await fake().maps.search('o', near);
    expect(places).toHaveLength(5);
    expect(places[0]?.name).toBe("O'Hare International Airport");
    const distances = places.map((p) => haversineMeters(near, p));
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it('excludes matches outside the Chicago area', async () => {
    const maps = new FakeMapsProvider(captureLogger().log, [
      { id: null, name: 'Park', address: null, lat: 41.88, lng: -88.5 },
      { id: null, name: 'Park', address: null, lat: 42.5, lng: -87.63 },
    ]);
    expect(await maps.search('Park', LOOP)).toEqual([]);
  });

  it('returns nothing when no name matches', async () => {
    expect(await fake().maps.search('zzz', LOOP)).toEqual([]);
  });
});

describe('FakeMapsProvider.lookup', () => {
  it('finds places by ID in the requested order and leaves out unknown IDs', async () => {
    const places = await fake().maps.lookup(['fake-willis-tower', 'gone', 'fake-navy-pier']);
    expect(places.map((place) => place.name)).toEqual(['Willis Tower', 'Navy Pier']);
  });
});

describe('usage logging', () => {
  it('logs a maps_request event without the query or coordinates', async () => {
    const { maps, logs } = fake();
    await maps.search('navy', LOOP);
    await maps.directions(LOOP, NAVY_PIER, TransportType.Walking);
    const events = logs.entries().filter((e) => e.event === 'maps_request');
    expect(events).toEqual([
      expect.objectContaining({
        provider: MapsProviderKind.Fake,
        operation: 'search',
        outcome: 'ok',
      }),
      expect.objectContaining({ operation: 'directions', outcome: 'ok' }),
    ]);
    expect(events[0]?.latencyMs).toEqual(expect.any(Number));
    expect(logs.text).not.toMatch(/navy|41\.8|87\.6/i);
  });
});
