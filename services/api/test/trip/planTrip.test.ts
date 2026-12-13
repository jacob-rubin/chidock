import { SelectionWarning, haversineMeters, type CompactStation } from '@chidock/shared';
import { FIXTURE_NOW, offsetMeters } from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { ApiError, ErrorCode } from '../../src/errors.js';
import { MapsUpstreamError, TransportType, type MapsProvider } from '../../src/maps/types.js';
import {
  LegKind,
  TripOutcome,
  TripPlanKind,
  routeTrip,
  selectTrip,
} from '../../src/trip/planTrip.js';
import { DESTINATION, ORIGIN, snapshotOf, spyMaps, station, tripStations } from './fixtures.js';
import { readerForSnapshot } from '../helpers.js';

type PlanTripInput = Parameters<typeof selectTrip>[0] & {
  reader: Parameters<typeof selectTrip>[1];
  maps: MapsProvider;
};

async function planTrip({ maps, reader, ...query }: PlanTripInput) {
  return routeTrip(await selectTrip(query, reader), maps);
}

function input(stations: CompactStation[], overrides: Partial<PlanTripInput> = {}) {
  return {
    from: ORIGIN,
    to: DESTINATION,
    minBikes: 2,
    minDocks: 2,
    reader: readerForSnapshot(snapshotOf(stations)),
    maps: spyMaps().maps,
    now: FIXTURE_NOW,
    ...overrides,
  };
}

const point = ({ lat, lng }: { lat: number; lng: number }) => ({ lat, lng });

describe('selectTrip', () => {
  const select = (stations: CompactStation[], overrides: Partial<PlanTripInput> = {}) => {
    const { maps: _maps, reader, ...query } = input(stations, overrides);
    return selectTrip(query, reader);
  };

  it('returns an outside plan when the destination is outside the service area', async () => {
    const to = offsetMeters(DESTINATION, 1900, 0);
    expect(await select(tripStations(), { to })).toEqual({
      kind: TripPlanKind.Outside,
      outcome: TripOutcome.DestinationOutsideServiceArea,
    });
  });

  it('returns a walk plan when one station serves both ends', async () => {
    const to = offsetMeters(ORIGIN, 300, 0);
    expect(await select([station('S', ORIGIN, 150)], { to })).toEqual({
      kind: TripPlanKind.Walk,
      from: ORIGIN,
      to,
    });
  });

  it('returns a ride plan with presented stations and warnings', async () => {
    const stations = [station('P', ORIGIN, 600), station('D', DESTINATION, -100)];
    expect(await select(stations)).toMatchObject({
      kind: TripPlanKind.Ride,
      from: ORIGIN,
      to: DESTINATION,
      pickup: { id: 'P', distanceMeters: 600, meetsThreshold: true },
      dropoff: { id: 'D', distanceMeters: 100, meetsThreshold: true },
      warnings: [SelectionWarning.FarPickup],
    });
  });
});

describe('planTrip: ok', () => {
  it('returns walk, ride, walk legs between origin, stations, and destination', async () => {
    const { maps, directions } = spyMaps();
    const [pickup, dropoff] = tripStations() as [CompactStation, CompactStation];
    const result = await planTrip(input([pickup, dropoff], { maps }));

    expect(result.outcome).toBe(TripOutcome.Ok);
    expect(result.legs.map((leg) => leg.kind)).toEqual([LegKind.Walk, LegKind.Ride, LegKind.Walk]);
    expect(result.legs.map((leg) => [leg.from, leg.to])).toEqual([
      [ORIGIN, point(pickup)],
      [point(pickup), point(dropoff)],
      [point(dropoff), DESTINATION],
    ]);
    expect(directions.mock.calls.map((call) => call[2])).toEqual([
      TransportType.Walking,
      TransportType.Cycling,
      TransportType.Walking,
    ]);
    expect(result.legs[1]?.distanceMeters).toBe(Math.round(haversineMeters(pickup, dropoff) * 1.3));
    expect(result.totals).toEqual({
      distanceMeters: result.legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
      durationSeconds: result.legs.reduce((sum, leg) => sum + leg.durationSeconds, 0),
    });
    expect(result.legs[0]?.polyline).toEqual([
      [ORIGIN.lat, ORIGIN.lng],
      [pickup.lat, pickup.lng],
    ]);
    expect(result.legs[0]?.steps).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  it('presents the stations with distance and threshold', async () => {
    const result = await planTrip(input(tripStations({ bikes: 4 }, { docks: 9 })));
    expect(result.pickup).toMatchObject({
      id: 'P',
      bikes: 4,
      distanceMeters: 100,
      meetsThreshold: true,
    });
    expect(result.dropoff).toMatchObject({
      id: 'D',
      docks: 9,
      distanceMeters: 100,
      meetsThreshold: true,
    });
    expect(result.pickup?.lastReportedAt).toBe(FIXTURE_NOW.toISOString());
  });

  it('uses minBikes for the pickup and minDocks for the dropoff', async () => {
    const stations = [
      ...tripStations({ bikes: 3 }, { docks: 3 }),
      station('P2', ORIGIN, 200, { bikes: 5 }),
      station('D2', DESTINATION, 200, { docks: 5 }),
    ];
    const result = await planTrip(input(stations, { minBikes: 5, minDocks: 4 }));
    expect([result.pickup?.id, result.dropoff?.id]).toEqual(['P2', 'D2']);
  });
});

describe('planTrip: walk_instead', () => {
  it('returns one walking leg and no stations when one station serves both ends', async () => {
    const { maps, directions } = spyMaps();
    const to = offsetMeters(ORIGIN, 300, 0);
    const result = await planTrip(input([station('S', ORIGIN, 150)], { to, maps }));
    expect(result).toMatchObject({
      outcome: TripOutcome.WalkInstead,
      pickup: null,
      dropoff: null,
      warnings: [],
    });
    expect(result.legs).toHaveLength(1);
    expect(result.legs[0]).toMatchObject({ kind: LegKind.Walk, from: ORIGIN, to });
    expect(directions).toHaveBeenCalledExactlyOnceWith(ORIGIN, to, TransportType.Walking);
    expect(result.totals).toEqual({
      distanceMeters: result.legs[0]?.distanceMeters,
      durationSeconds: result.legs[0]?.durationSeconds,
    });
  });
});

describe('planTrip: service area', () => {
  const emptyTrip = {
    pickup: null,
    dropoff: null,
    legs: [],
    totals: { distanceMeters: 0, durationSeconds: 0 },
    warnings: [],
  };

  it('rejects a destination 2 km from every station without calling maps', async () => {
    const { maps, directions } = spyMaps();
    const to = offsetMeters(DESTINATION, 1900, 0);
    const result = await planTrip(input(tripStations(), { to, maps }));
    expect(result).toEqual({ outcome: TripOutcome.DestinationOutsideServiceArea, ...emptyTrip });
    expect(directions).not.toHaveBeenCalled();
  });

  it('rejects a far origin when the destination is inside', async () => {
    const { maps, directions } = spyMaps();
    const from = offsetMeters(ORIGIN, -2000, 0);
    const result = await planTrip(input(tripStations(), { from, maps }));
    expect(result).toEqual({ outcome: TripOutcome.OriginOutsideServiceArea, ...emptyTrip });
    expect(directions).not.toHaveBeenCalled();
  });

  it('reports the destination first when both ends are outside', async () => {
    const from = offsetMeters(ORIGIN, -2000, 0);
    const to = offsetMeters(DESTINATION, 1900, 0);
    const result = await planTrip(input(tripStations(), { from, to }));
    expect(result.outcome).toBe(TripOutcome.DestinationOutsideServiceArea);
  });
});

describe('planTrip: warnings', () => {
  it('flags low availability at both ends, pickup first, with meetsThreshold false', async () => {
    const stations = [
      ...tripStations({ bikes: 1 }, { docks: 1 }),
      station('P-far', ORIGIN, 1000),
      station('D-far', DESTINATION, 1000),
    ];
    const result = await planTrip(input(stations));
    expect(result.warnings).toEqual([
      SelectionWarning.LowAvailabilityPickup,
      SelectionWarning.LowAvailabilityDropoff,
    ]);
    expect([result.pickup?.id, result.dropoff?.id]).toEqual(['P', 'D']);
    expect(result.pickup?.meetsThreshold).toBe(false);
    expect(result.dropoff?.meetsThreshold).toBe(false);
  });

  it('flags far stations at both ends', async () => {
    const stations = [station('P', ORIGIN, 600), station('D', DESTINATION, -700)];
    const result = await planTrip(input(stations));
    expect(result.outcome).toBe(TripOutcome.Ok);
    expect(result.warnings).toEqual([SelectionWarning.FarPickup, SelectionWarning.FarDropoff]);
    expect(result.pickup?.meetsThreshold).toBe(true);
  });
});

describe('planTrip: errors', () => {
  it('throws 503 NO_USABLE_STATION when no station has a bike', async () => {
    const stations = tripStations({ bikes: 0, ebikes: 0 }, { bikes: 0, ebikes: 0 });
    const error = await planTrip(input(stations)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 503, code: ErrorCode.NoUsableStation });
  });

  it('throws 503 NO_USABLE_STATION when no station takes returns', async () => {
    const stations = tripStations({ returning: false }, { returning: false });
    const error = await planTrip(input(stations)).catch((e: unknown) => e);
    expect(error).toMatchObject({ statusCode: 503, code: ErrorCode.NoUsableStation });
  });

  it('turns MapsUpstreamError into 502 MAPS_UPSTREAM_ERROR', async () => {
    const { maps, directions } = spyMaps();
    directions.mockRejectedValueOnce(new MapsUpstreamError('Apple Maps directions failed'));
    const error = await planTrip(input(tripStations(), { maps })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ statusCode: 502, code: ErrorCode.MapsUpstreamError });
    expect((error as Error).message).not.toMatch(/\d/);
  });

  it('lets other errors through unchanged', async () => {
    const { maps, directions } = spyMaps();
    const bug = new TypeError('bug');
    directions.mockRejectedValueOnce(bug);
    expect(await planTrip(input(tripStations(), { maps })).catch((e: unknown) => e)).toBe(bug);
  });
});
