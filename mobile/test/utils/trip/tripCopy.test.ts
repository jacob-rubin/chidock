import { StationMode } from '@chidock/shared/mobile';
import { CheckStatus, NoticeKind, TripPhase, type ActiveTrip } from '@/types/trip/tripTypes';
import {
  checkPhrase,
  noticeCopy,
  overline,
  stationCount,
  warningCopy,
} from '@/utils/trip/tripCopy';
import { startTrip } from '@/utils/trip/tripMachine';
import { dropoffStation, fromMyLocation, okTrip, pickupStation } from '@/test/fixtures/trip';

const T0 = Date.parse('2026-11-26T14:32:00Z');

function trip(overrides: Partial<ActiveTrip> = {}): ActiveTrip {
  const started = startTrip(
    { trip: okTrip(), minBikes: 2, minDocks: 2, plannedAt: new Date(T0) },
    fromMyLocation(),
    T0,
  );
  return { ...started!.trip, ...overrides };
}

test('counts bikes at the pickup and open docks at the dropoff', () => {
  expect(stationCount(StationMode.Pickup, pickupStation({ bikes: 8 }))).toBe('8 bikes');
  expect(stationCount(StationMode.Pickup, pickupStation({ bikes: 1 }))).toBe('1 bike');
  expect(stationCount(StationMode.Dropoff, dropoffStation({ docks: 6 }))).toBe('6 open docks');
  expect(stationCount(StationMode.Dropoff, dropoffStation({ docks: 1 }))).toBe('1 open dock');
});

test('the overline names the leg and flags a new station', () => {
  expect(overline(trip())).toBe('LEG 1 OF 3 · WALK TO PICKUP');
  expect(overline(trip({ replaced: { pickup: true, dropoff: false } }))).toBe(
    'LEG 1 OF 3 · WALK TO NEW PICKUP',
  );
  expect(overline(trip({ phase: TripPhase.Ride }))).toBe('LEG 2 OF 3 · RIDE TO DROPOFF');
  expect(
    overline(trip({ phase: TripPhase.Ride, replaced: { pickup: false, dropoff: true } })),
  ).toBe('LEG 2 OF 3 · RIDE TO NEW DROPOFF');
  expect(overline(trip({ phase: TripPhase.WalkToDestination }))).toBe('LEG 3 OF 3 · WALK TO WORK');
});

test('the check phrase only claims a recheck after a good answer', () => {
  expect(checkPhrase(null, T0)).toBeNull();
  expect(checkPhrase({ status: CheckStatus.Ok, checkedAt: T0 - 5_000 }, T0)).toBe(
    're-checked just now',
  );
  expect(checkPhrase({ status: CheckStatus.Low, checkedAt: T0 - 240_000 }, T0)).toBe(
    're-checked 4 min ago',
  );
  expect(checkPhrase({ status: CheckStatus.Stale, checkedAt: T0 }, T0)).toBe(
    'data may be outdated',
  );
  expect(checkPhrase({ status: CheckStatus.Failed, checkedAt: T0 }, T0)).toBe("couldn't recheck");
});

test('notice copy matches the design', () => {
  const riding = trip({ phase: TripPhase.Ride });
  expect(noticeCopy({ kind: NoticeKind.RidingConfirmed }, riding)).toEqual({
    title: "Welcome back — you're riding",
    body: 'Your dock is still free: Wells St & Hubbard St has 6 open docks, checked just now.',
  });

  const changed = trip({
    phase: TripPhase.Ride,
    dropoff: dropoffStation({ id: 'dropoff-2', name: 'Franklin St & Illinois St', docks: 4 }),
  });
  expect(
    noticeCopy(
      {
        kind: NoticeKind.StationChanged,
        mode: StationMode.Dropoff,
        previousName: 'Wells St & Hubbard St',
        extraWalkSeconds: 70,
      },
      changed,
    ),
  ).toEqual({
    title: 'Dropoff changed',
    body: 'Wells St & Hubbard St filled up. New dropoff: Franklin St & Illinois St, 4 open docks, about 1 min more walking.',
  });
  expect(
    noticeCopy(
      {
        kind: NoticeKind.StationChanged,
        mode: StationMode.Dropoff,
        previousName: 'Wells St & Hubbard St',
        extraWalkSeconds: -40,
      },
      changed,
    ).body,
  ).toContain('about the same walking.');
});

test('a pickup change names the new walk', () => {
  const copy = noticeCopy(
    {
      kind: NoticeKind.StationChanged,
      mode: StationMode.Pickup,
      previousName: 'Clinton St & Monroe St',
      extraWalkSeconds: 60,
    },
    trip({ pickup: pickupStation({ name: 'Canal St & Adams St', bikes: 5 }) }),
  );

  expect(copy).toEqual({
    title: 'Pickup changed',
    body: 'Clinton St & Monroe St ran low on bikes. New pickup: Canal St & Adams St, 5 bikes, 3 min walk.',
  });
});

test('a proposal shows both stations and the extra walk', () => {
  const current = trip({ phase: TripPhase.Ride, dropoff: dropoffStation({ docks: 0 }) });
  const copy = noticeCopy(
    {
      kind: NoticeKind.ReplacementProposed,
      mode: StationMode.Dropoff,
      replacement: {
        station: dropoffStation({ id: 'd2', name: 'Franklin St & Illinois St', docks: 4 }),
        legs: [current.legs[1], current.legs[2]],
        extraWalkSeconds: 360,
      },
    },
    current,
  );

  expect(copy).toEqual({
    title: 'Switch dropoff?',
    body: 'Wells St & Hubbard St has no open docks. Franklin St & Illinois St has 4 open docks, about 6 min more walking.',
  });
});

test('no replacement explains why the station stays', () => {
  const current = trip({ phase: TripPhase.Ride, dropoff: dropoffStation({ docks: 1 }) });

  expect(
    noticeCopy(
      { kind: NoticeKind.NoReplacement, mode: StationMode.Dropoff, lookupFailed: false },
      current,
    ),
  ).toEqual({
    title: 'Few docks left',
    body: 'Wells St & Hubbard St has 1 open dock, and no other station nearby has 2 or more open docks.',
  });
  expect(
    noticeCopy(
      { kind: NoticeKind.NoReplacement, mode: StationMode.Pickup, lookupFailed: true },
      trip({ pickup: pickupStation({ renting: false }) }),
    ),
  ).toEqual({
    title: 'No bikes',
    body: "Clinton St & Monroe St isn't renting bikes right now. ChiDock couldn't look for another station and will try again when you come back to the app.",
  });
});

test('the warning stays up for a kept, stale, or unchecked station on the current leg', () => {
  const kept = trip({
    phase: TripPhase.Ride,
    dropoff: dropoffStation({ docks: 0 }),
    checks: { pickup: null, dropoff: { status: CheckStatus.Low, checkedAt: T0 - 120_000 } },
  });
  expect(warningCopy(kept, T0)).toEqual({
    title: 'No open docks at your dropoff',
    body: 'Wells St & Hubbard St has no open docks, checked 2 min ago.',
  });

  const stale = trip({
    checks: { pickup: { status: CheckStatus.Stale, checkedAt: T0 }, dropoff: null },
  });
  expect(warningCopy(stale, T0)).toEqual({
    title: 'Station data may be outdated',
    body: 'Clinton St & Monroe St last showed 8 bikes.',
  });

  const failed = trip({
    checks: { pickup: { status: CheckStatus.Failed, checkedAt: null }, dropoff: null },
  });
  expect(warningCopy(failed, T0)).toEqual({
    title: "Couldn't recheck your pickup",
    body: 'Clinton St & Monroe St had 8 bikes when you planned this trip.',
  });

  expect(warningCopy(trip(), T0)).toBeNull();
  expect(warningCopy({ ...kept, phase: TripPhase.WalkToDestination }, T0)).toBeNull();
});
