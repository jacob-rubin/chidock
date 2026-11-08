import { describe, expect, it } from 'vitest';

import { FailureCode } from '../../src/failure.js';
import {
  errorCode,
  validateHealth,
  validateHistoryMeta,
  validateLatestDocument,
  validateNearby,
  validatePlaces,
  validateStationResponse,
  validateTrip,
} from '../../src/shapes.js';
import { caughtSync, nearbyBody, snapshotMeta, station, stationBody } from './helpers.js';

const NOW = new Date('2026-11-07T18:01:00.000Z');

function code(run: () => unknown): string {
  return caughtSync(run).message;
}

function leg(kind: string): Record<string, unknown> {
  return {
    kind,
    from: { lat: 41.88, lng: -87.63 },
    to: { lat: 41.89, lng: -87.61 },
    distanceMeters: 400,
    durationSeconds: 300,
    polyline: [[41.88, -87.63]],
    steps: [],
  };
}

function tripOk(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    outcome: 'ok',
    pickup: station({ id: 'p1' }),
    dropoff: station({ id: 'd1' }),
    legs: [leg('walk'), leg('ride'), leg('walk')],
    totals: { distanceMeters: 2500, durationSeconds: 900 },
    warnings: [],
    snapshot: snapshotMeta(),
    ...overrides,
  };
}

function tripWalk(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return tripOk({
    outcome: 'walk_instead',
    pickup: null,
    dropoff: null,
    legs: [leg('walk')],
    ...overrides,
  });
}

function compactStation(index: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `s${index}`,
    name: `Station ${index}`,
    lat: 41.88,
    lng: -87.63,
    capacity: 15,
    bikes: 5,
    ebikes: 1,
    docks: 10,
    renting: true,
    returning: true,
    lastReported: 1_794_000_000,
    ...overrides,
  };
}

function latestDocument(overrides: Record<string, unknown> = {}, count = 1500) {
  const stations = Array.from({ length: count }, (_, i) => compactStation(i));
  return {
    schemaVersion: 1,
    fetchedAt: { toDate: () => new Date('2026-11-07T18:00:00.000Z') },
    feedLastUpdated: 1_794_000_000,
    stationCount: stations.length,
    stations,
    ...overrides,
  };
}

describe('validateHealth', () => {
  it('accepts ok with a version and rejects anything else', () => {
    expect(validateHealth({ ok: true, version: 'abc' })).toEqual({ ok: true, version: 'abc' });
    expect(code(() => validateHealth({ ok: false, version: 'abc' }))).toBe(FailureCode.InvalidBody);
    expect(code(() => validateHealth({ ok: true }))).toBe(FailureCode.InvalidBody);
  });
});

describe('validateNearby', () => {
  it('accepts fresh, sorted stations that meet the threshold', () => {
    expect(validateNearby(nearbyBody()).stations.map((s) => s.id)).toEqual(['s1', 's2']);
  });

  it.each([
    ['no stations', nearbyBody([])],
    ['a missing field', nearbyBody([station({ docks: undefined })])],
    ['a missing distance', nearbyBody([station({ distanceMeters: undefined })])],
    ['unsorted distances', nearbyBody([station({ distanceMeters: 500 }), station({ id: 's2' })])],
    ['too few bikes', nearbyBody([station({ bikes: 0 })])],
    ['a station below the threshold', nearbyBody([station({ meetsThreshold: false })])],
    ['a missing snapshot', { stations: [station()] }],
    ['a non-object body', undefined],
  ])('rejects %s', (_name, body) => {
    expect(code(() => validateNearby(body))).toBe(FailureCode.InvalidBody);
  });

  it('rejects stale snapshots', () => {
    expect(code(() => validateNearby(nearbyBody(undefined, { stale: true })))).toBe(
      FailureCode.SnapshotStale,
    );
    expect(code(() => validateNearby(nearbyBody(undefined, { ageSeconds: 601 })))).toBe(
      FailureCode.SnapshotStale,
    );
  });
});

describe('validateStationResponse', () => {
  it('accepts a station and its snapshot', () => {
    expect(validateStationResponse(stationBody()).station.id).toBe('s1');
    expect(code(() => validateStationResponse({ snapshot: snapshotMeta() }))).toBe(
      FailureCode.InvalidBody,
    );
    expect(code(() => validateStationResponse(stationBody({ renting: 'yes' })))).toBe(
      FailureCode.InvalidBody,
    );
  });
});

describe('validateTrip', () => {
  it('accepts ok and walk_instead trips', () => {
    expect(validateTrip(tripOk()).outcome).toBe('ok');
    expect(validateTrip(tripWalk()).outcome).toBe('walk_instead');
  });

  it('rejects other outcomes', () => {
    expect(code(() => validateTrip(tripOk({ outcome: 'no_usable_pickup' })))).toBe(
      FailureCode.UnexpectedOutcome,
    );
    expect(code(() => validateTrip(tripOk({ outcome: 42 })))).toBe(FailureCode.InvalidBody);
  });

  it.each([
    ['a bad leg order', tripOk({ legs: [leg('ride'), leg('walk'), leg('walk')] })],
    ['an unknown leg kind', tripOk({ legs: [leg('walk'), leg('scooter'), leg('walk')] })],
    ['the same pickup and dropoff', tripOk({ dropoff: station({ id: 'p1' }) })],
    ['a missing pickup', tripOk({ pickup: null })],
    ['walk_instead with stations', tripWalk({ pickup: station() })],
    ['walk_instead with extra legs', tripWalk({ legs: [leg('walk'), leg('walk')] })],
  ])('rejects %s', (_name, body) => {
    expect(code(() => validateTrip(body))).toBe(FailureCode.InvalidBody);
  });

  it('rejects an ok trip with a stale snapshot', () => {
    expect(code(() => validateTrip(tripOk({ snapshot: snapshotMeta({ stale: true }) })))).toBe(
      FailureCode.SnapshotStale,
    );
  });
});

describe('validatePlaces', () => {
  const place = { name: 'Navy Pier', address: '600 E Grand Ave', lat: 41.8917, lng: -87.6086 };

  it('accepts named places with valid coordinates', () => {
    expect(validatePlaces({ places: [place, { ...place, address: null }] })).toHaveLength(2);
  });

  it.each([
    ['no places', { places: [] }],
    ['an empty name', { places: [{ ...place, name: '' }] }],
    ['an out-of-range latitude', { places: [{ ...place, lat: 200 }] }],
    ['a missing address field', { places: [{ name: 'x', lat: 1, lng: 1 }] }],
  ])('rejects %s', (_name, body) => {
    expect(code(() => validatePlaces(body))).toBe(FailureCode.InvalidBody);
  });
});

describe('validateLatestDocument', () => {
  it('returns the snapshot time and count', () => {
    expect(validateLatestDocument(latestDocument(), NOW)).toEqual({
      fetchedAt: new Date('2026-11-07T18:00:00.000Z'),
      stationCount: 1500,
    });
  });

  it.each([
    ['a different schema version', latestDocument({ schemaVersion: 2 })],
    ['a string fetchedAt', latestDocument({ fetchedAt: '2026-11-07T18:00:00.000Z' })],
    ['a count that differs from the stations', latestDocument({ stationCount: 1501 })],
    ['too few stations', latestDocument({}, 1499)],
    ['a malformed station', latestDocument({ stations: [compactStation(0, { lat: 95 })] }, 1)],
  ])('rejects %s', (_name, data) => {
    expect(code(() => validateLatestDocument(data, NOW))).toBe(FailureCode.InvalidBody);
  });

  it('rejects a snapshot older than 600 seconds', () => {
    expect(
      code(() => validateLatestDocument(latestDocument(), new Date('2026-11-07T18:10:01.000Z'))),
    ).toBe(FailureCode.SnapshotStale);
  });
});

describe('validateHistoryMeta', () => {
  const latest = { fetchedAt: new Date('2026-11-07T18:00:00.000Z'), stationCount: 1500 };

  it('requires a history copy with the same count', () => {
    expect(() => validateHistoryMeta({ stationCount: 1500 }, latest)).not.toThrow();
    expect(code(() => validateHistoryMeta(null, latest))).toBe(FailureCode.HistoryMissing);
    expect(code(() => validateHistoryMeta({ stationCount: 1499 }, latest))).toBe(
      FailureCode.HistoryMissing,
    );
  });
});

describe('errorCode', () => {
  it('reads the API error code', () => {
    expect(errorCode({ error: { code: 'VALIDATION_ERROR', message: 'Invalid' } })).toBe(
      'VALIDATION_ERROR',
    );
    expect(errorCode({})).toBeUndefined();
  });
});
