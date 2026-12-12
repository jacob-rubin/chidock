import { describe, expect, it } from 'vitest';

import type { CompactStation } from '../src/snapshot.js';
import {
  DEFAULT_THRESHOLD,
  FRESHNESS_SECONDS,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  NEAR_RADIUS_METERS,
  SERVICE_AREA_RADIUS_METERS,
  SelectionWarning,
  StationMode,
  availableCount,
  chooseSelection,
  isUsable,
  type NearbyStation,
} from '../src/selection.js';
import { FIXTURE_NOW_SECONDS as NOW, makeStation } from '../src/testing/index.js';

const candidate = (
  id: string,
  distanceMeters: number,
  count = 5,
  overrides: Partial<CompactStation> = {},
): NearbyStation => ({
  station: makeStation({ id, bikes: count, docks: count, ...overrides }),
  distanceMeters,
});

describe('selection constants and station rules', () => {
  it('keeps product constants and enum wire values', () => {
    expect([FRESHNESS_SECONDS, NEAR_RADIUS_METERS, SERVICE_AREA_RADIUS_METERS]).toEqual([
      3600, 400, 1500,
    ]);
    expect([DEFAULT_THRESHOLD, MIN_THRESHOLD, MAX_THRESHOLD]).toEqual([2, 1, 20]);
    expect(StationMode).toEqual({ Pickup: 'pickup', Dropoff: 'dropoff' });
  });

  it('counts bikes or docks and checks freshness and open flags', () => {
    const station = makeStation({ bikes: 4, ebikes: 3, docks: 9 });
    expect(availableCount(station, StationMode.Pickup)).toBe(4);
    expect(availableCount(station, StationMode.Dropoff)).toBe(9);
    expect(isUsable(makeStation({ lastReported: NOW - 3600 }), StationMode.Pickup, NOW)).toBe(true);
    expect(isUsable(makeStation({ lastReported: NOW - 3601 }), StationMode.Pickup, NOW)).toBe(
      false,
    );
    expect(isUsable(makeStation({ renting: false }), StationMode.Pickup, NOW)).toBe(false);
    expect(isUsable(makeStation({ returning: false }), StationMode.Dropoff, NOW)).toBe(false);
  });
});

describe.each([
  [StationMode.Pickup, SelectionWarning.LowAvailabilityPickup, SelectionWarning.FarPickup],
  [StationMode.Dropoff, SelectionWarning.LowAvailabilityDropoff, SelectionWarning.FarDropoff],
] as const)('chooseSelection (%s)', (mode, lowWarning, farWarning) => {
  it('chooses a qualifying station within 400 m with no warning', () => {
    const nearest = candidate('near', 300);
    expect(chooseSelection(mode, { nearest, lowAvailability: candidate('low', 100, 1) })).toEqual({
      ...nearest,
      warning: null,
    });
  });

  it('prefers the low-availability fallback when qualifying stations are far', () => {
    const nearest = candidate('far', 900);
    const low = candidate('low', 200, 2);
    expect(chooseSelection(mode, { nearest, lowAvailability: low })).toEqual({
      ...low,
      warning: lowWarning,
    });
  });

  it('uses a far qualifying station when no nonzero nearby fallback exists', () => {
    const nearest = candidate('far', 900);
    expect(chooseSelection(mode, { nearest, lowAvailability: null })).toEqual({
      ...nearest,
      warning: farWarning,
    });
  });

  it('returns null without candidates', () => {
    expect(chooseSelection(mode, { nearest: null, lowAvailability: null })).toBeNull();
  });
});
