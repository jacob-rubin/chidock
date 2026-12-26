import { StationMode, type LatLng } from '@chidock/shared/mobile';
import type { Station, TripLeg } from '@/services/api/types';
import {
  CheckStatus,
  HandoffTarget,
  NoticeKind,
  RentalReturn,
  TripEffectKind,
  TripEventType,
  TripPhase,
  type ActiveTrip,
  type Replacement,
  type TripEvent,
} from '@/types/trip/tripTypes';
import { reduceTrip, startTrip } from '@/utils/trip/tripMachine';
import {
  DROPOFF_AT,
  dropoffStation,
  fromMyLocation,
  LOOP,
  NAVY_PIER,
  okTrip,
  PICKUP_AT,
  pickupStation,
  walkInsteadTrip,
} from '@/test/fixtures/trip';

const T0 = Date.parse('2026-11-26T14:32:00Z');
const plannedAt = new Date(T0);
const METERS_PER_DEGREE = 111_195;

function north(at: LatLng, meters: number): LatLng {
  return { lat: at.lat + meters / METERS_PER_DEGREE, lng: at.lng };
}

function begin(): ActiveTrip {
  const started = startTrip(
    { trip: okTrip(), minBikes: 2, minDocks: 2, plannedAt },
    fromMyLocation(),
    T0,
  );
  if (!started) throw new Error('trip did not start');
  return started.trip;
}

function run(trip: ActiveTrip, ...events: TripEvent[]) {
  let current = trip;
  let effects: ReturnType<typeof reduceTrip>['effects'] = [];
  for (const event of events) {
    ({ trip: current, effects } = reduceTrip(current, event));
  }
  return { trip: current, effects };
}

const at = (position: LatLng, offset = 0): TripEvent => ({
  type: TripEventType.PositionUpdated,
  position,
  at: T0 + offset,
});
const back = (position: LatLng | null = null): TripEvent => ({
  type: TripEventType.Foregrounded,
  position,
  at: T0 + 60_000,
});
const opened = (target: HandoffTarget): TripEvent => ({
  type: TripEventType.HandoffOpened,
  target,
});

function riding(): ActiveTrip {
  return run(begin(), at(PICKUP_AT)).trip;
}

function leg(kind: TripLeg['kind'], from: LatLng, to: LatLng, durationSeconds: number): TripLeg {
  return {
    kind,
    from,
    to,
    distanceMeters: 300,
    durationSeconds,
    polyline: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    steps: [],
  };
}

const FRANKLIN_AT = { lat: 41.8907, lng: -87.6355 };
const CANAL_AT = { lat: 41.8795, lng: -87.6395 };

function dropoffReplacement(extraWalkSeconds: number): Replacement {
  const station = dropoffStation({
    id: 'dropoff-2',
    name: 'Franklin St & Illinois St',
    docks: 4,
    ...FRANKLIN_AT,
  });
  return {
    station,
    legs: [
      leg('ride', PICKUP_AT, FRANKLIN_AT, 500),
      leg('walk', FRANKLIN_AT, NAVY_PIER, 120 + extraWalkSeconds),
    ],
    extraWalkSeconds,
  };
}

function pickupReplacement(extraWalkSeconds: number): Replacement {
  const station = pickupStation({
    id: 'pickup-2',
    name: 'Canal St & Adams St',
    bikes: 5,
    ...CANAL_AT,
  });
  return {
    station,
    legs: [leg('walk', LOOP, CANAL_AT, 240), leg('ride', CANAL_AT, DROPOFF_AT, 560)],
    extraWalkSeconds,
  };
}

function below(
  mode: StationMode,
  replacement: Replacement | null,
  options: { manual?: boolean; station?: Station | null; lookupFailed?: boolean } = {},
): TripEvent {
  const current = mode === StationMode.Pickup ? pickupStation() : dropoffStation();
  return {
    type: TripEventType.StationBelowMinimum,
    mode,
    stationId: current.id,
    station:
      options.station === undefined
        ? mode === StationMode.Pickup
          ? pickupStation({ bikes: 1 })
          : dropoffStation({ docks: 0 })
        : options.station,
    replacement,
    lookupFailed: options.lookupFailed ?? false,
    manual: options.manual ?? false,
    at: T0 + 90_000,
  };
}

function checked(mode: StationMode, station: Station, stale = false): TripEvent {
  return {
    type: TripEventType.StationChecked,
    mode,
    stationId: station.id,
    station,
    stale,
    at: T0 + 90_000,
  };
}

const recheck = (mode: StationMode, manual = false) => ({
  kind: TripEffectKind.Recheck,
  mode,
  manual,
});
const persist = { kind: TripEffectKind.Persist };

test('starts on the walk to the pickup and rechecks the pickup', () => {
  const started = startTrip(
    { trip: okTrip(), minBikes: 3, minDocks: 2, plannedAt },
    fromMyLocation(),
    T0,
  );

  expect(started?.trip).toMatchObject({
    version: 1,
    phase: TripPhase.WalkToPickup,
    minBikes: 3,
    minDocks: 2,
    startedAt: T0,
    arrivedAt: null,
    pickup: pickupStation(),
    dropoff: dropoffStation(),
    notice: null,
  });
  expect(started?.trip.legs).toHaveLength(3);
  expect(started?.effects).toEqual([recheck(StationMode.Pickup), persist]);
});

test('cannot start without a pickup, a dropoff, and three legs', () => {
  expect(
    startTrip(
      { trip: walkInsteadTrip(), minBikes: 2, minDocks: 2, plannedAt },
      fromMyLocation(),
      T0,
    ),
  ).toBeNull();
});

test('advances to Ride within 30 m of the pickup and rechecks the dropoff', () => {
  const outside = run(begin(), at(north(PICKUP_AT, 31)));
  expect(outside.trip.phase).toBe(TripPhase.WalkToPickup);

  const inside = reduceTrip(outside.trip, at(north(PICKUP_AT, 29)));
  expect(inside.trip.phase).toBe(TripPhase.Ride);
  expect(inside.effects).toEqual([recheck(StationMode.Dropoff), persist]);
});

test('a position that changes nothing has no effects', () => {
  const trip = run(begin(), at(north(LOOP, 5))).trip;

  const result = reduceTrip(trip, at(north(LOOP, 10)));

  expect(result.trip).toBe(trip);
  expect(result.effects).toEqual([]);
});

test('skips to WalkToDestination when the first position after a return is at the dropoff', () => {
  const trip = run(begin(), opened(HandoffTarget.AppleMaps)).trip;

  const result = reduceTrip(trip, back(DROPOFF_AT));

  expect(result.trip.phase).toBe(TripPhase.WalkToDestination);
  expect(result.trip.pendingHandoff).toBeNull();
  expect(result.effects).toEqual([persist]);
});

test('arrives within 30 m of the destination', () => {
  const walking = run(riding(), at(DROPOFF_AT)).trip;
  expect(walking.phase).toBe(TripPhase.WalkToDestination);

  const result = reduceTrip(walking, at(north(NAVY_PIER, 20), 600_000));

  expect(result.trip).toMatchObject({ phase: TripPhase.Arrived, arrivedAt: T0 + 600_000 });
  expect(result.effects).toEqual([{ kind: TripEffectKind.Arrived }, persist]);
  expect(reduceTrip(result.trip, at(LOOP)).trip).toBe(result.trip);
});

test('starts the ride on return from Divvy', () => {
  const trip = run(begin(), opened(HandoffTarget.Divvy)).trip;
  expect(trip).toMatchObject({ pendingHandoff: HandoffTarget.Divvy });

  const result = reduceTrip(trip, back());

  expect(result.trip).toMatchObject({
    phase: TripPhase.Ride,
    pendingHandoff: null,
    awaitingRideConfirmation: true,
    nearPickup: true,
  });
  expect(result.effects).toEqual([recheck(StationMode.Dropoff), persist]);
});

test('a return from Divvy after reaching the pickup still confirms the ride', () => {
  const result = run(riding(), opened(HandoffTarget.Divvy), back(PICKUP_AT));

  expect(result.trip).toMatchObject({ phase: TripPhase.Ride, awaitingRideConfirmation: true });
  expect(result.effects).toEqual([recheck(StationMode.Dropoff), persist]);
});

const cancelUnlock: TripEvent = { type: TripEventType.UnlockCancelled };

test('cancelling an unlock returns to the pickup and waits there for a retry', () => {
  const returned = run(begin(), opened(HandoffTarget.Divvy), back(PICKUP_AT)).trip;
  expect(returned.phase).toBe(TripPhase.Ride);

  const cancelled = reduceTrip(returned, cancelUnlock);
  expect(cancelled.trip).toMatchObject({
    phase: TripPhase.WalkToPickup,
    awaitingRideConfirmation: false,
    notice: null,
  });
  expect(cancelled.effects).toEqual([recheck(StationMode.Pickup), persist]);

  const waiting = run(cancelled.trip, at(PICKUP_AT), back(PICKUP_AT)).trip;
  expect(waiting.phase).toBe(TripPhase.WalkToPickup);

  const retried = run(waiting, opened(HandoffTarget.Divvy), back(PICKUP_AT)).trip;
  expect(retried).toMatchObject({
    phase: TripPhase.Ride,
    rentalReturn: RentalReturn.Cancellable,
  });
});

test('cancelling after the ride was confirmed clears the riding notice', () => {
  const confirmed = run(
    begin(),
    opened(HandoffTarget.Divvy),
    back(),
    checked(StationMode.Dropoff, dropoffStation()),
  ).trip;
  expect(confirmed.notice).toEqual({ kind: NoticeKind.RidingConfirmed });

  expect(run(confirmed, cancelUnlock).trip.notice).toBeNull();
});

test('an unlock opened far from the pickup can still be cancelled', () => {
  const far = north(PICKUP_AT, 200);
  const returned = run(begin(), opened(HandoffTarget.Divvy), back(far), at(far)).trip;
  expect(returned.rentalReturn).toBe(RentalReturn.Cancellable);

  const cancelled = run(returned, cancelUnlock, at(far)).trip;
  expect(cancelled.phase).toBe(TripPhase.WalkToPickup);
  expect(run(cancelled, at(PICKUP_AT)).trip.phase).toBe(TripPhase.Ride);
});

test('leaving the pickup area after cancelling restores normal arrival', () => {
  const cancelled = run(begin(), opened(HandoffTarget.Divvy), back(PICKUP_AT), cancelUnlock).trip;
  const away = run(cancelled, at(north(PICKUP_AT, 100))).trip;

  expect(run(away, at(PICKUP_AT)).trip.phase).toBe(TripPhase.Ride);
});

test('an unlock cannot be cancelled without a scanner return or after the ride', () => {
  const arrivedAtPickup = riding();
  expect(reduceTrip(arrivedAtPickup, cancelUnlock).trip).toBe(arrivedAtPickup);

  const docked = run(begin(), opened(HandoffTarget.Divvy), back(), at(DROPOFF_AT)).trip;
  expect(docked).toMatchObject({ phase: TripPhase.WalkToDestination, rentalReturn: null });
  expect(reduceTrip(docked, cancelUnlock).trip).toBe(docked);
});

test('keeps the unlock shortcut near the pickup until the rider is 60 m away', () => {
  const atPickup = riding();
  expect(atPickup.nearPickup).toBe(true);

  expect(run(atPickup, at(north(PICKUP_AT, 55))).trip.nearPickup).toBe(true);
  expect(run(atPickup, at(north(PICKUP_AT, 65))).trip.nearPickup).toBe(false);
});

test('re-checks the pickup on return during the first walk', () => {
  const result = run(begin(), opened(HandoffTarget.AppleMaps), back(north(LOOP, 40)));

  expect(result.trip.phase).toBe(TripPhase.WalkToPickup);
  expect(result.effects).toEqual([recheck(StationMode.Pickup), persist]);
});

test('re-checks the dropoff on every return during the ride', () => {
  const result = run(riding(), at(north(PICKUP_AT, 300)), back());

  expect(result.effects).toEqual([recheck(StationMode.Dropoff)]);
});

test('confirms riding after the dropoff check', () => {
  const trip = run(begin(), opened(HandoffTarget.Divvy), back()).trip;

  const result = reduceTrip(trip, checked(StationMode.Dropoff, dropoffStation({ docks: 7 })));

  expect(result.trip).toMatchObject({
    awaitingRideConfirmation: false,
    notice: { kind: NoticeKind.RidingConfirmed },
    dropoff: { docks: 7 },
    checks: { dropoff: { status: CheckStatus.Ok, checkedAt: T0 + 90_000 } },
  });
  expect(result.effects).toEqual([persist]);
});

test('a stale snapshot marks the check without confirming the dock', () => {
  const trip = run(begin(), opened(HandoffTarget.Divvy), back()).trip;

  const result = reduceTrip(trip, checked(StationMode.Dropoff, dropoffStation(), true));

  expect(result.trip.notice).toBeNull();
  expect(result.trip.checks.dropoff).toEqual({ status: CheckStatus.Stale, checkedAt: T0 + 90_000 });
});

test('a check result for a station the rider has left is dropped', () => {
  const trip = riding();

  const late = reduceTrip(trip, checked(StationMode.Pickup, pickupStation({ bikes: 0 })));
  const other = reduceTrip(trip, {
    ...(checked(StationMode.Dropoff, dropoffStation()) as Extract<
      TripEvent,
      { type: TripEventType.StationChecked }
    >),
    stationId: 'dropoff-old',
  });

  expect(late).toEqual({ trip, effects: [] });
  expect(other).toEqual({ trip, effects: [] });
});

test('replaces the dropoff and redraws legs 2 and 3 when the walk grows by 3 min or less', () => {
  const trip = riding();
  const replacement = dropoffReplacement(180);

  const result = reduceTrip(trip, below(StationMode.Dropoff, replacement));

  expect(result.trip.dropoff).toEqual(replacement.station);
  expect(result.trip.legs).toEqual([trip.legs[0], ...replacement.legs]);
  expect(result.trip).toMatchObject({
    replaced: { dropoff: true },
    checks: { dropoff: { status: CheckStatus.Ok, checkedAt: T0 + 90_000 } },
    notice: {
      kind: NoticeKind.StationChanged,
      mode: StationMode.Dropoff,
      previousName: 'Wells St & Hubbard St',
      extraWalkSeconds: 180,
    },
  });
  expect(result.effects).toEqual([persist]);
});

test('asks before a dropoff change that adds more than 3 min of walking', () => {
  const replacement = dropoffReplacement(181);

  const result = reduceTrip(riding(), below(StationMode.Dropoff, replacement));

  expect(result.trip.dropoff).toEqual(dropoffStation({ docks: 0 }));
  expect(result.trip.notice).toEqual({
    kind: NoticeKind.ReplacementProposed,
    mode: StationMode.Dropoff,
    replacement,
  });
  expect(result.trip.checks.dropoff?.status).toBe(CheckStatus.Low);
});

test('accepting the proposal switches the station', () => {
  const replacement = dropoffReplacement(400);
  const proposed = run(riding(), below(StationMode.Dropoff, replacement)).trip;

  const result = reduceTrip(proposed, { type: TripEventType.ProposalAccepted, at: T0 + 95_000 });

  expect(result.trip.dropoff).toEqual(replacement.station);
  expect(result.trip.notice).toMatchObject({
    kind: NoticeKind.StationChanged,
    extraWalkSeconds: 400,
  });
  expect(result.effects).toEqual([persist]);
});

test('declining keeps the station; background checks stay quiet until the rider rechecks', () => {
  const declined = run(riding(), below(StationMode.Dropoff, dropoffReplacement(400)), {
    type: TripEventType.ProposalDeclined,
  }).trip;
  expect(declined).toMatchObject({ kept: { dropoff: true }, notice: null });

  const quiet = reduceTrip(declined, below(StationMode.Dropoff, dropoffReplacement(60)));
  expect(quiet.trip.dropoff.id).toBe('dropoff-1');
  expect(quiet.trip.notice).toBeNull();
  expect(quiet.trip.checks.dropoff?.status).toBe(CheckStatus.Low);

  const asked = reduceTrip(declined, {
    type: TripEventType.RecheckRequested,
    mode: StationMode.Dropoff,
  });
  expect(asked).toEqual({ trip: declined, effects: [recheck(StationMode.Dropoff, true)] });

  const manual = reduceTrip(
    declined,
    below(StationMode.Dropoff, dropoffReplacement(400), { manual: true }),
  );
  expect(manual.trip.notice?.kind).toBe(NoticeKind.ReplacementProposed);
});

test('replaces the pickup and redraws legs 1 and 2', () => {
  const trip = begin();
  const replacement = pickupReplacement(120);

  const result = reduceTrip(trip, below(StationMode.Pickup, replacement));

  expect(result.trip.pickup).toEqual(replacement.station);
  expect(result.trip.legs).toEqual([...replacement.legs, trip.legs[2]]);
  expect(result.trip.notice).toMatchObject({
    kind: NoticeKind.StationChanged,
    mode: StationMode.Pickup,
    previousName: 'Clinton St & Monroe St',
  });
});

test('keeps the station when no replacement exists, and dismissing keeps it quietly', () => {
  const result = reduceTrip(riding(), below(StationMode.Dropoff, null));

  expect(result.trip.dropoff.docks).toBe(0);
  expect(result.trip.notice).toEqual({
    kind: NoticeKind.NoReplacement,
    mode: StationMode.Dropoff,
    lookupFailed: false,
  });
  expect(result.trip.checks.dropoff?.status).toBe(CheckStatus.Low);

  const dismissed = reduceTrip(result.trip, { type: TripEventType.NoticeDismissed });
  expect(dismissed.trip).toMatchObject({ notice: null, kept: { dropoff: true } });
  expect(dismissed.effects).toEqual([persist]);
});

test('a station that left the feed keeps its last counts', () => {
  const result = reduceTrip(
    riding(),
    below(StationMode.Dropoff, null, { station: null, lookupFailed: true }),
  );

  expect(result.trip.dropoff).toEqual(dropoffStation());
  expect(result.trip.notice).toMatchObject({ kind: NoticeKind.NoReplacement, lookupFailed: true });
});

test('a failed check keeps the route and the time of the last good answer', () => {
  const confirmed = run(riding(), checked(StationMode.Dropoff, dropoffStation())).trip;

  const result = reduceTrip(confirmed, {
    type: TripEventType.CheckFailed,
    mode: StationMode.Dropoff,
    stationId: 'dropoff-1',
    at: T0 + 200_000,
  });

  expect(result.trip.checks.dropoff).toEqual({
    status: CheckStatus.Failed,
    checkedAt: T0 + 90_000,
  });
  expect(result.trip.legs).toEqual(confirmed.legs);
  expect(result.effects).toEqual([persist]);
});

test('a recovered station clears the warning and the kept choice', () => {
  const kept = run(riding(), below(StationMode.Dropoff, null), {
    type: TripEventType.NoticeDismissed,
  }).trip;

  const result = reduceTrip(kept, checked(StationMode.Dropoff, dropoffStation({ docks: 5 })));

  expect(result.trip).toMatchObject({
    kept: { dropoff: false },
    checks: { dropoff: { status: CheckStatus.Ok } },
  });
});

test('leaving the first walk drops a pickup proposal', () => {
  const proposed = run(begin(), below(StationMode.Pickup, pickupReplacement(400))).trip;
  expect(proposed.notice?.kind).toBe(NoticeKind.ReplacementProposed);

  expect(run(proposed, at(PICKUP_AT)).trip.notice).toBeNull();
});

test('saving the commute records it on the trip', () => {
  const result = reduceTrip(begin(), { type: TripEventType.CommuteSaved, commuteId: 'c9' });

  expect(result.trip.request.commuteId).toBe('c9');
  expect(result.effects).toEqual([persist]);
});

test('persists after handoffs and dismissals; ending asks to end', () => {
  expect(reduceTrip(begin(), opened(HandoffTarget.AppleMaps)).effects).toEqual([persist]);
  expect(reduceTrip(begin(), { type: TripEventType.Ended }).effects).toEqual([
    { kind: TripEffectKind.Ended },
  ]);
});
