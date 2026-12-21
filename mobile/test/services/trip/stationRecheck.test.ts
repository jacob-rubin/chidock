import { StationMode, type LatLng } from '@chidock/shared/mobile';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import type { ApiClient } from '@/services/api/client';
import { LegKind, type Station, type TripLeg } from '@/services/api/types';
import { recheckStation } from '@/services/trip/stationRecheck';
import { TripEventType, TripPhase, type ActiveTrip } from '@/types/trip/tripTypes';
import { startTrip } from '@/utils/trip/tripMachine';
import {
  DROPOFF_AT,
  dropoffStation,
  fromMyLocation,
  LOOP,
  NAVY_PIER,
  okTrip,
  PICKUP_AT,
  pickupStation,
  SNAPSHOT,
} from '@/test/fixtures/trip';

const NOW = Date.parse('2026-11-26T14:40:00Z');
const FRANKLIN = dropoffStation({
  id: 'dropoff-2',
  name: 'Franklin St & Illinois St',
  docks: 4,
  lat: 41.8907,
  lng: -87.6355,
});
const CANAL = pickupStation({
  id: 'pickup-2',
  name: 'Canal St & Adams St',
  bikes: 5,
  lat: 41.8795,
  lng: -87.6395,
});

function trip(phase = TripPhase.WalkToPickup): ActiveTrip {
  const started = startTrip(
    { trip: okTrip(), minBikes: 3, minDocks: 2, plannedAt: new Date(NOW) },
    fromMyLocation(),
    NOW,
  );
  return { ...started!.trip, phase };
}

function leg(kind: TripLeg['kind'], from: LatLng, to: LatLng, durationSeconds: number): TripLeg {
  return {
    kind,
    from,
    to,
    distanceMeters: 400,
    durationSeconds,
    polyline: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    steps: [],
  };
}

type FakeApi = Pick<ApiClient, 'station' | 'nearbyStations' | 'directions'>;

function fakeApi({
  station,
  nearby = [],
  durations = {},
}: {
  station: (id: string) => Station | Error;
  nearby?: Station[] | Error;
  durations?: Partial<Record<LegKind, number>> | Error;
}) {
  const api = {
    station: jest.fn(async (id: string) => {
      const answer = station(id);
      if (answer instanceof Error) throw answer;
      return { station: answer, snapshot: SNAPSHOT };
    }),
    nearbyStations: jest.fn(async () => {
      if (nearby instanceof Error) throw nearby;
      return { stations: nearby, snapshot: SNAPSHOT };
    }),
    directions: jest.fn(async ({ from, to, mode }: { from: LatLng; to: LatLng; mode: LegKind }) => {
      if (durations instanceof Error) throw durations;
      return leg(mode, from, to, durations[mode] ?? 100);
    }),
  } satisfies FakeApi;
  return api;
}

const deps = (api: FakeApi, position: LatLng | null = null) => ({ api, position, now: () => NOW });

test('a pickup that still meets the minimum is confirmed', async () => {
  const api = fakeApi({ station: () => pickupStation({ bikes: 6, meetsThreshold: true }) });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api));

  expect(api.station).toHaveBeenCalledWith('pickup-1', { mode: StationMode.Pickup, min: 3 });
  expect(event).toEqual({
    type: TripEventType.StationChecked,
    mode: StationMode.Pickup,
    stationId: 'pickup-1',
    station: pickupStation({ bikes: 6, meetsThreshold: true }),
    stale: false,
    at: NOW,
  });
  expect(api.nearbyStations).not.toHaveBeenCalled();
});

test('a stale snapshot is reported as stale', async () => {
  const api = fakeApi({ station: () => pickupStation({ meetsThreshold: true }) });
  api.station.mockResolvedValueOnce({
    station: pickupStation({ meetsThreshold: true }),
    snapshot: { ...SNAPSHOT, stale: true },
  });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api));

  expect(event).toMatchObject({ type: TripEventType.StationChecked, stale: true });
});

test('a full dropoff finds the nearest other dock to the destination and routes from the rider', async () => {
  const rider = { lat: 41.884, lng: -87.636 };
  const api = fakeApi({
    station: () => dropoffStation({ docks: 0, meetsThreshold: false }),
    nearby: [dropoffStation(), FRANKLIN],
    durations: { [LegKind.Ride]: 500, [LegKind.Walk]: 190 },
  });

  const event = await recheckStation(
    trip(TripPhase.Ride),
    StationMode.Dropoff,
    true,
    deps(api, rider),
  );

  expect(api.station).toHaveBeenCalledWith('dropoff-1', { mode: StationMode.Dropoff, min: 2 });
  expect(api.nearbyStations).toHaveBeenCalledWith({
    at: { lat: NAVY_PIER.lat, lng: NAVY_PIER.lng },
    mode: StationMode.Dropoff,
    min: 2,
    limit: 2,
  });
  expect(api.directions).toHaveBeenCalledWith({
    from: rider,
    to: { lat: FRANKLIN.lat, lng: FRANKLIN.lng },
    mode: LegKind.Ride,
  });
  expect(api.directions).toHaveBeenCalledWith({
    from: { lat: FRANKLIN.lat, lng: FRANKLIN.lng },
    to: { lat: NAVY_PIER.lat, lng: NAVY_PIER.lng },
    mode: LegKind.Walk,
  });
  expect(event).toMatchObject({
    type: TripEventType.StationBelowMinimum,
    mode: StationMode.Dropoff,
    stationId: 'dropoff-1',
    station: { docks: 0 },
    manual: true,
    lookupFailed: false,
    at: NOW,
    // The old last walk took 120 s.
    replacement: { station: FRANKLIN, extraWalkSeconds: 70 },
  });
});

test('without a position the new ride starts where the old one did', async () => {
  const api = fakeApi({
    station: () => dropoffStation({ docks: 0, meetsThreshold: false }),
    nearby: [FRANKLIN],
  });

  await recheckStation(trip(TripPhase.Ride), StationMode.Dropoff, false, deps(api));

  expect(api.directions).toHaveBeenCalledWith(
    expect.objectContaining({
      from: { lat: PICKUP_AT.lat, lng: PICKUP_AT.lng },
      mode: LegKind.Ride,
    }),
  );
});

test('a pickup change compares the new walk with the walk left to the old pickup', async () => {
  // Four fifths of the way along a 3 min walk, about 36 s remain.
  const rider = {
    lat: LOOP.lat + (PICKUP_AT.lat - LOOP.lat) * 0.8,
    lng: LOOP.lng + (PICKUP_AT.lng - LOOP.lng) * 0.8,
  };
  const api = fakeApi({
    station: () => pickupStation({ bikes: 0, meetsThreshold: false }),
    nearby: [CANAL],
    durations: { [LegKind.Walk]: 300, [LegKind.Ride]: 560 },
  });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api, rider));

  expect(api.nearbyStations).toHaveBeenCalledWith({
    at: rider,
    mode: StationMode.Pickup,
    min: 3,
    limit: 2,
  });
  expect(api.directions).toHaveBeenCalledWith({
    from: rider,
    to: { lat: CANAL.lat, lng: CANAL.lng },
    mode: LegKind.Walk,
  });
  expect(api.directions).toHaveBeenCalledWith({
    from: { lat: CANAL.lat, lng: CANAL.lng },
    to: { lat: DROPOFF_AT.lat, lng: DROPOFF_AT.lng },
    mode: LegKind.Ride,
  });
  expect(event.type).toBe(TripEventType.StationBelowMinimum);
  const extra =
    event.type === TripEventType.StationBelowMinimum ? event.replacement?.extraWalkSeconds : null;
  expect(extra).toBeCloseTo(264, 0);
});

test('no other qualifying station keeps the current one', async () => {
  const api = fakeApi({
    station: () => dropoffStation({ docks: 1, meetsThreshold: false }),
    nearby: [dropoffStation()],
  });

  const event = await recheckStation(trip(TripPhase.Ride), StationMode.Dropoff, false, deps(api));

  expect(event).toMatchObject({ replacement: null, lookupFailed: false, station: { docks: 1 } });
  expect(api.directions).not.toHaveBeenCalled();
});

test('a station that left the feed is treated as below the minimum', async () => {
  const api = fakeApi({
    station: () => new ApiFailure(ApiFailureKind.NotFound, 404, null),
    nearby: [FRANKLIN],
  });

  const event = await recheckStation(trip(TripPhase.Ride), StationMode.Dropoff, false, deps(api));

  expect(event).toMatchObject({
    type: TripEventType.StationBelowMinimum,
    station: null,
    replacement: { station: FRANKLIN },
  });
});

test('a failed station check reports a failure', async () => {
  const api = fakeApi({ station: () => new ApiFailure(ApiFailureKind.Offline, null, null) });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api));

  expect(event).toEqual({
    type: TripEventType.CheckFailed,
    mode: StationMode.Pickup,
    stationId: 'pickup-1',
    at: NOW,
  });
});

test.each([
  ['the nearby search', { nearby: new ApiFailure(ApiFailureKind.Timeout, null, null) }],
  [
    'directions',
    { nearby: [FRANKLIN], durations: new ApiFailure(ApiFailureKind.Unavailable, 503, null) },
  ],
])('a failure in %s reports a low station with no replacement', async (_name, options) => {
  const api = fakeApi({
    station: () => dropoffStation({ docks: 0, meetsThreshold: false }),
    ...options,
  });

  const event = await recheckStation(trip(TripPhase.Ride), StationMode.Dropoff, false, deps(api));

  expect(event).toMatchObject({ replacement: null, lookupFailed: true, station: { docks: 0 } });
});

test('a stale low count cannot trigger a replacement search', async () => {
  const station = pickupStation({ bikes: 0, meetsThreshold: false });
  const api = fakeApi({ station: () => station });
  api.station.mockResolvedValueOnce({ station, snapshot: { ...SNAPSHOT, stale: true } });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api));

  expect(event).toMatchObject({ type: TripEventType.StationChecked, stale: true });
  expect(api.nearbyStations).not.toHaveBeenCalled();
});

test('a stale nearby list cannot supply a replacement', async () => {
  const api = fakeApi({ station: () => pickupStation({ bikes: 0, meetsThreshold: false }) });
  api.nearbyStations.mockResolvedValueOnce({
    stations: [CANAL],
    snapshot: { ...SNAPSHOT, stale: true },
  });

  const event = await recheckStation(trip(), StationMode.Pickup, false, deps(api));

  expect(event).toMatchObject({
    type: TripEventType.StationBelowMinimum,
    replacement: null,
    lookupFailed: true,
  });
  expect(api.directions).not.toHaveBeenCalled();
});
