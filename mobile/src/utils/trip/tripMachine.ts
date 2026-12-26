import { haversineMeters, StationMode, type LatLng } from '@chidock/shared/mobile';
import type { Station } from '@/services/api/types';
import type { JourneyRequest, SelectedTrip } from '@/types/journeyTypes';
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
  type TripEffect,
  type TripEvent,
  type TripNotice,
} from '@/types/trip/tripTypes';

/** A leg ends within this distance of its station or the destination (product spec). */
export const ARRIVAL_RADIUS_METERS = 30;
/** "Unlock in Divvy" stays offered until the rider is this far from the pickup. */
export const PICKUP_AREA_METERS = 60;
/** A replacement that adds more walking than this waits for the rider's approval. */
export const AUTO_SWITCH_EXTRA_SECONDS = 180;

export interface TripStep {
  trip: ActiveTrip;
  effects: TripEffect[];
}

const PHASES = [
  TripPhase.WalkToPickup,
  TripPhase.Ride,
  TripPhase.WalkToDestination,
  TripPhase.Arrived,
] as const;

/** Each station is rechecked only while the rider is heading to it. */
const checkPhase: Record<StationMode, TripPhase> = {
  [StationMode.Pickup]: TripPhase.WalkToPickup,
  [StationMode.Dropoff]: TripPhase.Ride,
};

const stationKey: Record<StationMode, 'pickup' | 'dropoff'> = {
  [StationMode.Pickup]: 'pickup',
  [StationMode.Dropoff]: 'dropoff',
};

function phaseIndex(phase: TripPhase): number {
  return PHASES.indexOf(phase);
}

function point({ lat, lng }: LatLng): LatLng {
  return { lat, lng };
}

function addEffect(effects: TripEffect[], effect: TripEffect): void {
  const duplicate = effects.some(
    (existing) =>
      existing.kind === effect.kind &&
      (existing.kind !== TripEffectKind.Recheck ||
        (effect.kind === TripEffectKind.Recheck && existing.mode === effect.mode)),
  );
  if (!duplicate) {
    effects.push(effect);
  }
}

function noticeMode(notice: TripNotice | null): StationMode | null {
  if (!notice || notice.kind === NoticeKind.RidingConfirmed) {
    return null;
  }
  return notice.mode;
}

export function startTrip(
  { trip, minBikes, minDocks }: SelectedTrip,
  request: JourneyRequest,
  now: number,
): TripStep | null {
  const [walk, ride, lastWalk] = trip.legs;
  if (!trip.pickup || !trip.dropoff || !walk || !ride || !lastWalk || trip.legs.length !== 3) {
    return null;
  }
  return {
    trip: {
      version: 1,
      request,
      minBikes,
      minDocks,
      pickup: trip.pickup,
      dropoff: trip.dropoff,
      legs: [walk, ride, lastWalk],
      phase: TripPhase.WalkToPickup,
      startedAt: now,
      arrivedAt: null,
      pendingHandoff: null,
      rentalReturn: null,
      nearPickup: false,
      awaitingRideConfirmation: false,
      checks: { [StationMode.Pickup]: null, [StationMode.Dropoff]: null },
      kept: { [StationMode.Pickup]: false, [StationMode.Dropoff]: false },
      replaced: { [StationMode.Pickup]: false, [StationMode.Dropoff]: false },
      notice: null,
    },
    effects: [
      { kind: TripEffectKind.Recheck, mode: StationMode.Pickup, manual: false },
      { kind: TripEffectKind.Persist },
    ],
  };
}

function enterPhase(
  trip: ActiveTrip,
  phase: TripPhase,
  at: number,
  effects: TripEffect[],
): ActiveTrip {
  if (phaseIndex(phase) <= phaseIndex(trip.phase)) {
    return trip;
  }
  let next: ActiveTrip = { ...trip, phase };
  const mode = noticeMode(trip.notice);
  if (mode && phaseIndex(phase) > phaseIndex(checkPhase[mode])) {
    next = { ...next, notice: null };
  }
  if (phase === TripPhase.Ride) {
    addEffect(effects, { kind: TripEffectKind.Recheck, mode: StationMode.Dropoff, manual: false });
  } else {
    next = {
      ...next,
      nearPickup: false,
      awaitingRideConfirmation: false,
      notice: next.notice?.kind === NoticeKind.RidingConfirmed ? null : next.notice,
    };
  }
  if (phase === TripPhase.Arrived) {
    next = { ...next, arrivedAt: at };
    addEffect(effects, { kind: TripEffectKind.Arrived });
  }
  return next;
}

/** Moves to the furthest checkpoint within reach, so a rider returning past a station catches up. */
function applyPosition(
  trip: ActiveTrip,
  position: LatLng,
  at: number,
  effects: TripEffect[],
): ActiveTrip {
  if (
    trip.phase === TripPhase.Arrived ||
    trip.pendingHandoff === HandoffTarget.Divvy ||
    trip.rentalReturn === RentalReturn.Confirming
  ) {
    return trip;
  }
  const within = (target: LatLng) =>
    haversineMeters(position, point(target)) <= ARRIVAL_RADIUS_METERS;
  const current = phaseIndex(trip.phase);
  let target: TripPhase = trip.phase;
  if (within(trip.request.destination)) {
    target = TripPhase.Arrived;
  } else if (current <= phaseIndex(TripPhase.Ride) && within(trip.dropoff)) {
    target = TripPhase.WalkToDestination;
  } else if (
    current === phaseIndex(TripPhase.WalkToPickup) &&
    trip.rentalReturn !== RentalReturn.Cancelled &&
    within(trip.pickup)
  ) {
    target = TripPhase.Ride;
  }

  let next = enterPhase(trip, target, at, effects);
  if (phaseIndex(next.phase) <= phaseIndex(TripPhase.Ride)) {
    const nearPickup = haversineMeters(position, point(next.pickup)) <= PICKUP_AREA_METERS;
    const rentalReturn = nearPickup ? next.rentalReturn : null;
    if (nearPickup !== next.nearPickup || rentalReturn !== next.rentalReturn) {
      next = { ...next, nearPickup, rentalReturn };
    }
  }
  return next;
}

function isCurrent(trip: ActiveTrip, mode: StationMode, stationId: string): boolean {
  return trip.phase === checkPhase[mode] && trip[stationKey[mode]].id === stationId;
}

function applyReplacement(
  trip: ActiveTrip,
  mode: StationMode,
  replacement: Replacement,
  at: number,
): ActiveTrip {
  const [first, second] = replacement.legs;
  const legs: ActiveTrip['legs'] =
    mode === StationMode.Pickup ? [first, second, trip.legs[2]] : [trip.legs[0], first, second];
  return {
    ...trip,
    [stationKey[mode]]: replacement.station,
    legs,
    rentalReturn:
      mode === StationMode.Pickup && trip.rentalReturn === RentalReturn.Cancelled
        ? null
        : trip.rentalReturn,
    nearPickup: mode === StationMode.Pickup ? false : trip.nearPickup,
    awaitingRideConfirmation: mode === StationMode.Dropoff ? false : trip.awaitingRideConfirmation,
    replaced: { ...trip.replaced, [mode]: true },
    kept: { ...trip.kept, [mode]: false },
    checks: { ...trip.checks, [mode]: { status: CheckStatus.Ok, checkedAt: at } },
    notice: {
      kind: NoticeKind.StationChanged,
      mode,
      previousName: trip[stationKey[mode]].name,
      extraWalkSeconds: replacement.extraWalkSeconds,
    },
  };
}

function stationChecked(
  trip: ActiveTrip,
  mode: StationMode,
  station: Station,
  stale: boolean,
  at: number,
): ActiveTrip {
  const confirm = mode === StationMode.Dropoff && trip.awaitingRideConfirmation;
  return {
    ...trip,
    [stationKey[mode]]: station,
    checks: {
      ...trip.checks,
      [mode]: { status: stale ? CheckStatus.Stale : CheckStatus.Ok, checkedAt: at },
    },
    kept: { ...trip.kept, [mode]: false },
    awaitingRideConfirmation: confirm ? false : trip.awaitingRideConfirmation,
    notice: confirm && !stale ? { kind: NoticeKind.RidingConfirmed } : null,
  };
}

function stationBelowMinimum(
  trip: ActiveTrip,
  event: Extract<TripEvent, { type: TripEventType.StationBelowMinimum }>,
): ActiveTrip {
  const { mode, replacement, at } = event;
  // A background check never overrides the rider's choice to keep a station.
  const mayChange = !trip.kept[mode] || event.manual;
  const base: ActiveTrip = {
    ...trip,
    [stationKey[mode]]: event.station ?? trip[stationKey[mode]],
    awaitingRideConfirmation: mode === StationMode.Dropoff ? false : trip.awaitingRideConfirmation,
  };

  if (replacement && mayChange && replacement.extraWalkSeconds <= AUTO_SWITCH_EXTRA_SECONDS) {
    return applyReplacement(base, mode, replacement, at);
  }

  const checkedAt = event.station ? at : (trip.checks[mode]?.checkedAt ?? null);
  const low: ActiveTrip = {
    ...base,
    checks: { ...trip.checks, [mode]: { status: CheckStatus.Low, checkedAt } },
  };
  if (!mayChange) {
    return low;
  }
  return {
    ...low,
    notice: replacement
      ? { kind: NoticeKind.ReplacementProposed, mode, replacement }
      : { kind: NoticeKind.NoReplacement, mode, lookupFailed: event.lookupFailed },
  };
}

function reduce(trip: ActiveTrip, event: TripEvent, effects: TripEffect[]): ActiveTrip {
  switch (event.type) {
    case TripEventType.PositionUpdated:
      return applyPosition(trip, event.position, event.at, effects);

    case TripEventType.HandoffOpened:
      return { ...trip, pendingHandoff: event.target };

    case TripEventType.HandoffFailed:
      return trip.pendingHandoff === event.target ? { ...trip, pendingHandoff: null } : trip;

    case TripEventType.RentalAnswered: {
      if (trip.rentalReturn !== RentalReturn.Confirming) return trip;
      if (event.unlocked) {
        const next = enterPhase(trip, TripPhase.Ride, event.at, effects);
        addEffect(effects, {
          kind: TripEffectKind.Recheck,
          mode: StationMode.Dropoff,
          manual: false,
        });
        return { ...next, rentalReturn: null, awaitingRideConfirmation: true, nearPickup: true };
      }
      const walking = trip.phase === TripPhase.WalkToPickup;
      addEffect(effects, {
        kind: TripEffectKind.Recheck,
        mode: walking ? StationMode.Pickup : StationMode.Dropoff,
        manual: false,
      });
      return { ...trip, rentalReturn: walking ? RentalReturn.Cancelled : null };
    }

    case TripEventType.Foregrounded: {
      if (trip.rentalReturn === RentalReturn.Confirming) return trip;
      let next: ActiveTrip = trip.pendingHandoff ? { ...trip, pendingHandoff: null } : trip;
      if (
        trip.pendingHandoff === HandoffTarget.Divvy &&
        phaseIndex(trip.phase) <= phaseIndex(TripPhase.Ride)
      ) {
        return {
          ...next,
          rentalReturn: RentalReturn.Confirming,
          awaitingRideConfirmation: false,
          notice: trip.notice?.kind === NoticeKind.RidingConfirmed ? null : trip.notice,
        };
      }
      if (event.position) {
        next = applyPosition(next, event.position, event.at, effects);
      }
      if (next.phase === TripPhase.WalkToPickup || next.phase === TripPhase.Ride) {
        const mode = next.phase === TripPhase.Ride ? StationMode.Dropoff : StationMode.Pickup;
        addEffect(effects, { kind: TripEffectKind.Recheck, mode, manual: false });
      }
      return next;
    }

    case TripEventType.StationChecked:
      return isCurrent(trip, event.mode, event.stationId)
        ? stationChecked(trip, event.mode, event.station, event.stale, event.at)
        : trip;

    case TripEventType.StationBelowMinimum:
      return isCurrent(trip, event.mode, event.stationId) ? stationBelowMinimum(trip, event) : trip;

    case TripEventType.CheckFailed:
      if (!isCurrent(trip, event.mode, event.stationId)) {
        return trip;
      }
      return {
        ...trip,
        notice: null,
        awaitingRideConfirmation:
          event.mode === StationMode.Dropoff ? false : trip.awaitingRideConfirmation,
        checks: {
          ...trip.checks,
          [event.mode]: {
            status: CheckStatus.Failed,
            checkedAt: trip.checks[event.mode]?.checkedAt ?? null,
          },
        },
      };

    case TripEventType.RecheckRequested:
      if (trip.phase === checkPhase[event.mode]) {
        addEffect(effects, { kind: TripEffectKind.Recheck, mode: event.mode, manual: true });
      }
      return trip;

    case TripEventType.ProposalAccepted: {
      const { notice } = trip;
      if (notice?.kind !== NoticeKind.ReplacementProposed) {
        return trip;
      }
      return trip.phase === checkPhase[notice.mode]
        ? applyReplacement(trip, notice.mode, notice.replacement, event.at)
        : { ...trip, notice: null };
    }

    case TripEventType.ProposalDeclined: {
      const { notice } = trip;
      if (notice?.kind !== NoticeKind.ReplacementProposed) {
        return trip;
      }
      return { ...trip, notice: null, kept: { ...trip.kept, [notice.mode]: true } };
    }

    case TripEventType.NoticeDismissed: {
      const { notice } = trip;
      if (!notice) {
        return trip;
      }
      // Carrying on after "no other station" keeps this one, so later checks stay quiet.
      const kept =
        notice.kind === NoticeKind.NoReplacement
          ? { ...trip.kept, [notice.mode]: true }
          : trip.kept;
      return { ...trip, notice: null, kept };
    }

    case TripEventType.CommuteSaved:
      return { ...trip, request: { ...trip.request, commuteId: event.commuteId } };

    case TripEventType.Ended:
      addEffect(effects, { kind: TripEffectKind.Ended });
      return trip;
  }
}

export function reduceTrip(trip: ActiveTrip, event: TripEvent): TripStep {
  const effects: TripEffect[] = [];
  const next = reduce(trip, event, effects);
  if (next !== trip) {
    addEffect(effects, { kind: TripEffectKind.Persist });
  }
  return { trip: next, effects };
}
