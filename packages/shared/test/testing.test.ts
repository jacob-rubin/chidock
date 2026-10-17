import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { parseStationInformation, parseStationStatus } from '../src/gbfs.js';
import { haversineMeters } from '../src/geo.js';
import { parseSnapshot } from '../src/snapshot.js';
import * as testing from '../src/testing/index.js';
import {
  FIXTURE_NOW,
  FIXTURE_NOW_SECONDS,
  LOOP,
  makeSnapshot,
  makeStation,
  offsetMeters,
  sampleStationInformationFeed,
  sampleStationStatusFeed,
} from '../src/testing/index.js';

describe('@chidock/shared/testing', () => {
  it('exports exactly the documented helpers', () => {
    expect(Object.keys(testing).sort()).toEqual(
      [
        'FIXTURE_NOW',
        'FIXTURE_NOW_SECONDS',
        'LOOP',
        'makeSnapshot',
        'makeStation',
        'offsetMeters',
        'sampleStationInformationFeed',
        'sampleStationStatusFeed',
      ].sort(),
    );
  });

  it('does not import Vitest', () => {
    const dir = fileURLToPath(new URL('../src/testing/', import.meta.url));
    for (const file of readdirSync(dir)) {
      expect(readFileSync(dir + file, 'utf8'), file).not.toMatch(/vitest/);
    }
  });

  it('fixes the clock', () => {
    expect(FIXTURE_NOW_SECONDS).toBe(1791851700);
    expect(FIXTURE_NOW.getTime()).toBe(FIXTURE_NOW_SECONDS * 1000);
    expect(LOOP).toEqual({ lat: 41.8781, lng: -87.6298 });
  });
});

describe('offsetMeters', () => {
  it('moves exactly north along a meridian', () => {
    const point = offsetMeters(LOOP, 1499, 0);
    expect(point.lng).toBe(LOOP.lng);
    expect(point.lat).toBeGreaterThan(LOOP.lat);
    expect(haversineMeters(LOOP, point)).toBeCloseTo(1499, 6);
  });

  it('moves south and west for negative offsets', () => {
    const point = offsetMeters(LOOP, -200, -300);
    expect(point.lat).toBeLessThan(LOOP.lat);
    expect(point.lng).toBeLessThan(LOOP.lng);
  });

  it.each([
    [0, 400, 400],
    [300, 400, 500],
    [-900, 0, 900],
  ])('offsets %s m north and %s m east to about %s m away', (north, east, expected) => {
    expect(
      Math.abs(haversineMeters(LOOP, offsetMeters(LOOP, north, east)) - expected),
    ).toBeLessThan(1);
  });
});

describe('makeStation', () => {
  it('builds a fresh, open station at the Loop by default', () => {
    expect(makeStation()).toStrictEqual({
      id: '1945195957167804800',
      name: 'Test Station',
      lat: LOOP.lat,
      lng: LOOP.lng,
      capacity: 15,
      bikes: 5,
      ebikes: 1,
      docks: 8,
      renting: true,
      returning: true,
      lastReported: FIXTURE_NOW_SECONDS,
    });
  });

  it('applies overrides and returns a new object each call', () => {
    const station = makeStation({ id: 'x', bikes: 0, renting: false });
    expect(station).toMatchObject({ id: 'x', bikes: 0, renting: false, docks: 8 });
    expect(makeStation()).not.toBe(makeStation());
  });
});

describe('makeSnapshot', () => {
  it('wraps stations in a valid snapshot fetched at FIXTURE_NOW', () => {
    const stations = [makeStation({ id: 'a' }), makeStation({ id: 'b' })];
    const snapshot = makeSnapshot(stations);

    expect(snapshot).toEqual({
      schemaVersion: 1,
      fetchedAt: FIXTURE_NOW,
      feedLastUpdated: FIXTURE_NOW_SECONDS,
      stationCount: 2,
      stations,
    });
    expect(parseSnapshot(snapshot)).toEqual(snapshot);
  });

  it('accepts a custom fetch time', () => {
    const fetchedAt = new Date('2026-10-12T08:14:00Z');
    expect(makeSnapshot([], fetchedAt)).toMatchObject({ fetchedAt, stationCount: 0 });
  });
});

describe('sample feeds', () => {
  it('are frozen', () => {
    expect(Object.isFrozen(sampleStationInformationFeed.data.stations[0])).toBe(true);
    expect(Object.isFrozen(sampleStationStatusFeed.data.stations)).toBe(true);
  });

  it('cover the Divvy data quirks', () => {
    const info = parseStationInformation(sampleStationInformationFeed);
    const status = parseStationStatus(sampleStationStatusFeed);
    const infoIds = new Set(info.stations.map((s) => s.station_id));
    const statusIds = new Set(status.stations.map((s) => s.station_id));
    const both = status.stations.filter((s) => infoIds.has(s.station_id));
    const capacity = new Map(info.stations.map((s) => [s.station_id, s.capacity]));

    expect(both.length).toBeGreaterThanOrEqual(6);
    expect([...infoIds].some((id) => /^\d{19}$/.test(id))).toBe(true);
    expect([...infoIds].some((id) => id.length === 36 && id.split('-').length === 5)).toBe(true);
    expect(both.some((s) => s.last_reported < FIXTURE_NOW_SECONDS - 3600)).toBe(true);
    expect(
      both.some(
        (s) => !s.is_renting && !s.is_returning && s.last_reported >= FIXTURE_NOW_SECONDS - 3600,
      ),
    ).toBe(true);
    expect(
      both.some(
        (s) => s.num_bikes_available + s.num_docks_available < (capacity.get(s.station_id) ?? 0),
      ),
    ).toBe(true);
    expect([...infoIds].some((id) => !statusIds.has(id))).toBe(true);
    expect([...statusIds].some((id) => !infoIds.has(id))).toBe(true);
    expect(status.invalidCount).toBe(1);
  });
});
