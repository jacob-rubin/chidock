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
  checkServiceArea,
  isUsable,
  nearbyStations,
  selectStation,
} from '../src/selection.js';
import {
  FIXTURE_NOW_SECONDS as NOW,
  LOOP,
  makeStation,
  offsetMeters,
} from '../src/testing/index.js';

function stationAt(northMeters: number, overrides: Partial<CompactStation> = {}): CompactStation {
  return makeStation({ ...offsetMeters(LOOP, northMeters, 0), ...overrides });
}

function withCount(
  mode: StationMode,
  northMeters: number,
  count: number,
  overrides: Partial<CompactStation> = {},
): CompactStation {
  const counts = mode === StationMode.Pickup ? { bikes: count, ebikes: 0 } : { docks: count };
  return stationAt(northMeters, { id: `${mode}-${northMeters}m`, ...counts, ...overrides });
}

const MODES = [
  [StationMode.Pickup, SelectionWarning.LowAvailabilityPickup, SelectionWarning.FarPickup],
  [StationMode.Dropoff, SelectionWarning.LowAvailabilityDropoff, SelectionWarning.FarDropoff],
] as const;

describe('constants', () => {
  it('match the product spec', () => {
    expect(FRESHNESS_SECONDS).toBe(3600);
    expect(NEAR_RADIUS_METERS).toBe(400);
    expect(SERVICE_AREA_RADIUS_METERS).toBe(1500);
    expect(DEFAULT_THRESHOLD).toBe(2);
    expect(MIN_THRESHOLD).toBe(1);
    expect(MAX_THRESHOLD).toBe(20);
  });
});

describe('enums', () => {
  it('keep the string values the API returns', () => {
    expect(StationMode).toEqual({ Pickup: 'pickup', Dropoff: 'dropoff' });
    expect(SelectionWarning).toEqual({
      LowAvailabilityPickup: 'LOW_AVAILABILITY_PICKUP',
      LowAvailabilityDropoff: 'LOW_AVAILABILITY_DROPOFF',
      FarPickup: 'FAR_PICKUP',
      FarDropoff: 'FAR_DROPOFF',
    });
  });
});

describe('availableCount', () => {
  it('counts all bikes (including e-bikes) for pickup and open docks for dropoff', () => {
    const station = makeStation({ bikes: 4, ebikes: 3, docks: 9 });
    expect(availableCount(station, StationMode.Pickup)).toBe(4);
    expect(availableCount(station, StationMode.Dropoff)).toBe(9);
  });
});

describe('isUsable', () => {
  it('accepts a report exactly FRESHNESS_SECONDS old and rejects one a second older', () => {
    for (const mode of [StationMode.Pickup, StationMode.Dropoff] as const) {
      expect(isUsable(makeStation({ lastReported: NOW - 3600 }), mode, NOW)).toBe(true);
      expect(isUsable(makeStation({ lastReported: NOW - 3601 }), mode, NOW)).toBe(false);
    }
  });

  it('checks renting for pickup and returning for dropoff, independently', () => {
    const notRenting = makeStation({ renting: false, returning: true });
    const notReturning = makeStation({ renting: true, returning: false });

    expect(isUsable(notRenting, StationMode.Pickup, NOW)).toBe(false);
    expect(isUsable(notRenting, StationMode.Dropoff, NOW)).toBe(true);
    expect(isUsable(notReturning, StationMode.Pickup, NOW)).toBe(true);
    expect(isUsable(notReturning, StationMode.Dropoff, NOW)).toBe(false);
  });
});

describe.each(MODES)('selectStation (%s)', (mode, lowWarning, farWarning) => {
  it('1. chooses the nearest usable station meeting the threshold within 400 m, with no warning', () => {
    const near = withCount(mode, 100, 5);
    const farther = withCount(mode, 300, 9);
    const result = selectStation(mode, LOOP, 2, [farther, near], NOW);

    expect(result?.station).toBe(near);
    expect(result?.warning).toBeNull();
    expect(result?.distanceMeters).toBeCloseTo(100, 6);
  });

  it('1b. treats 399 m as near and 401 m as far', () => {
    expect(selectStation(mode, LOOP, 2, [withCount(mode, 399, 5)], NOW)?.warning).toBeNull();
    expect(selectStation(mode, LOOP, 2, [withCount(mode, 401, 5)], NOW)?.warning).toBe(farWarning);
  });

  it('2. skips a closer station below the threshold for a farther one within 400 m that meets it', () => {
    const closeButLow = withCount(mode, 100, 1);
    const meets = withCount(mode, 300, 2);
    const result = selectStation(mode, LOOP, 2, [closeButLow, meets], NOW);

    expect(result?.station).toBe(meets);
    expect(result?.warning).toBeNull();
  });

  it('3. never chooses a stale station; a report exactly 3,600 s old is usable', () => {
    const stale = withCount(mode, 50, 9, { lastReported: NOW - 3601 });
    const edge = withCount(mode, 300, 9, { lastReported: NOW - 3600 });

    expect(selectStation(mode, LOOP, 2, [stale, edge], NOW)?.station).toBe(edge);
    expect(selectStation(mode, LOOP, 2, [stale], NOW)).toBeNull();
  });

  it('4. skips a closed but fresh station', () => {
    const closed = withCount(mode, 50, 9, { renting: false, returning: false });
    const open = withCount(mode, 300, 9);

    expect(selectStation(mode, LOOP, 2, [closed, open], NOW)?.station).toBe(open);
  });

  it('5a. with no station meeting N within 400 m, chooses the nearest of equal low counts with a low-availability warning', () => {
    const at100 = withCount(mode, 100, 1);
    const at300 = withCount(mode, 300, 1);
    const farButMeets = withCount(mode, 900, 9);
    const result = selectStation(mode, LOOP, 2, [farButMeets, at300, at100], NOW);

    expect(result?.station).toBe(at100);
    expect(result?.warning).toBe(lowWarning);
  });

  it('5b. with low availability, prefers the highest count over distance', () => {
    const at100 = withCount(mode, 100, 1);
    const at300 = withCount(mode, 300, 2);
    const result = selectStation(mode, LOOP, 3, [at100, at300], NOW);

    expect(result?.station).toBe(at300);
    expect(result?.warning).toBe(lowWarning);
  });

  it('5c. low availability ignores near stations with a count of 0, stale, or closed', () => {
    const empty = withCount(mode, 50, 0);
    const stale = withCount(mode, 100, 1, { lastReported: NOW - 4000 });
    const closed = withCount(mode, 150, 1, { renting: false, returning: false });
    const low = withCount(mode, 350, 1);
    const result = selectStation(mode, LOOP, 2, [empty, stale, closed, low], NOW);

    expect(result?.station).toBe(low);
    expect(result?.warning).toBe(lowWarning);
  });

  it('6. with nothing usable and nonzero within 400 m, returns a farther station meeting N with a far warning', () => {
    const emptyNear = withCount(mode, 100, 0);
    const staleNear = withCount(mode, 200, 9, { lastReported: NOW - 3601 });
    const far = withCount(mode, 900, 5);
    const result = selectStation(mode, LOOP, 2, [emptyNear, staleNear, far], NOW);

    expect(result?.station).toBe(far);
    expect(result?.warning).toBe(farWarning);
    expect(result?.distanceMeters).toBeCloseTo(900, 6);
  });

  it('7. returns null when no usable station qualifies anywhere', () => {
    expect(selectStation(mode, LOOP, 2, [], NOW)).toBeNull();
    expect(
      selectStation(
        mode,
        LOOP,
        2,
        [
          withCount(mode, 100, 9, { lastReported: NOW - 7200 }),
          withCount(mode, 200, 9, { renting: false, returning: false }),
          withCount(mode, 300, 0),
          withCount(mode, 900, 1),
        ],
        NOW,
      ),
    ).toBeNull();
  });

  it('8. breaks distance ties by id', () => {
    const b = withCount(mode, 100, 5, { id: 'b' });
    const a = withCount(mode, 100, 5, { id: 'a' });
    expect(selectStation(mode, LOOP, 2, [b, a], NOW)?.station.id).toBe('a');

    const lowB = withCount(mode, 100, 1, { id: 'b' });
    const lowA = withCount(mode, 100, 1, { id: 'a' });
    expect(selectStation(mode, LOOP, 2, [lowB, lowA], NOW)?.station.id).toBe('a');

    const farB = withCount(mode, 900, 5, { id: 'b' });
    const farA = withCount(mode, 900, 5, { id: 'a' });
    expect(selectStation(mode, LOOP, 2, [farB, farA], NOW)?.station.id).toBe('a');
  });
});

describe('selectStation counts', () => {
  it('9. uses bikes (including e-bikes) for pickup and docks for dropoff', () => {
    const allEbikesNoDocks = stationAt(100, { id: 'ebikes', bikes: 2, ebikes: 2, docks: 0 });
    const docksOnly = stationAt(200, { id: 'docks', bikes: 0, ebikes: 0, docks: 2 });

    expect(
      selectStation(StationMode.Pickup, LOOP, 2, [allEbikesNoDocks, docksOnly], NOW)?.station.id,
    ).toBe('ebikes');
    expect(
      selectStation(StationMode.Dropoff, LOOP, 2, [allEbikesNoDocks, docksOnly], NOW)?.station.id,
    ).toBe('docks');
  });
});

describe('10. nearbyStations', () => {
  const stations = [
    withCount(StationMode.Pickup, 800, 5, { id: 'e' }),
    withCount(StationMode.Pickup, 100, 1, { id: 'below-min' }),
    withCount(StationMode.Pickup, 200, 5, { id: 'b' }),
    withCount(StationMode.Pickup, 150, 5, { id: 'stale', lastReported: NOW - 3601 }),
    withCount(StationMode.Pickup, 300, 5, { id: 'c2' }),
    withCount(StationMode.Pickup, 300, 5, { id: 'c1' }),
    withCount(StationMode.Pickup, 250, 5, { id: 'closed', renting: false }),
    withCount(StationMode.Pickup, 50, 2, { id: 'a' }),
  ];

  it('returns usable stations meeting min, sorted by distance then id', () => {
    const result = nearbyStations(StationMode.Pickup, LOOP, 2, stations, NOW, 10);

    expect(result.map((r) => r.station.id)).toEqual(['a', 'b', 'c1', 'c2', 'e']);
    expect(result[0]?.distanceMeters).toBeCloseTo(50, 6);
  });

  it('respects limit and min', () => {
    expect(
      nearbyStations(StationMode.Pickup, LOOP, 2, stations, NOW, 2).map((r) => r.station.id),
    ).toEqual(['a', 'b']);
    expect(
      nearbyStations(StationMode.Pickup, LOOP, 1, stations, NOW, 2).map((r) => r.station.id),
    ).toEqual(['a', 'below-min']);
    expect(
      nearbyStations(StationMode.Pickup, LOOP, 3, stations, NOW, 10).map((r) => r.station.id),
    ).toEqual(['b', 'c1', 'c2', 'e']);
    expect(nearbyStations(StationMode.Pickup, LOOP, 2, stations, NOW, 0)).toEqual([]);
  });

  it('uses the mode for usability and counts', () => {
    const result = nearbyStations(StationMode.Dropoff, LOOP, 2, stations, NOW, 10);
    expect(result.map((r) => r.station.id)).toEqual([
      'a',
      'below-min',
      'b',
      'closed',
      'c1',
      'c2',
      'e',
    ]);
  });
});

describe('11. checkServiceArea', () => {
  it('is true at 1,499 m and false at 1,501 m from the only station', () => {
    const station = makeStation();
    expect(checkServiceArea(offsetMeters(LOOP, 1499, 0), [station])).toBe(true);
    expect(checkServiceArea(offsetMeters(LOOP, 1501, 0), [station])).toBe(false);
  });

  it('counts stale and closed stations', () => {
    const point = offsetMeters(LOOP, 1000, 0);
    expect(checkServiceArea(point, [makeStation({ lastReported: 0 })])).toBe(true);
    expect(checkServiceArea(point, [makeStation({ renting: false, returning: false })])).toBe(true);
  });

  it('is false with no stations', () => {
    expect(checkServiceArea(LOOP, [])).toBe(false);
  });
});
