import { StationMode } from '@chidock/shared/mobile';
import type { Station } from '@/services/api/types';
import {
  CheckStatus,
  NoticeKind,
  TripPhase,
  type ActiveTrip,
  type StationCheck,
  type TripNotice,
} from '@/types/trip/tripTypes';
import { formatAge, formatCount, formatMinutes } from '@/utils/format';

export interface Copy {
  title: string;
  body: string;
}

interface ModeWords {
  station: (trip: ActiveTrip) => Station;
  min: (trip: ActiveTrip) => number;
  count: (station: Station) => number;
  open: (station: Station) => boolean;
  unit: [singular: string, plural: string];
  none: string;
  closed: string;
  role: string;
  few: string;
  noneTitle: string;
}

const words: Record<StationMode, ModeWords> = {
  [StationMode.Pickup]: {
    station: (trip) => trip.pickup,
    min: (trip) => trip.minBikes,
    count: (station) => station.bikes,
    open: (station) => station.renting,
    unit: ['bike', 'bikes'],
    none: 'has no bikes',
    closed: "isn't renting bikes right now",
    role: 'pickup',
    few: 'Few bikes left',
    noneTitle: 'No bikes',
  },
  [StationMode.Dropoff]: {
    station: (trip) => trip.dropoff,
    min: (trip) => trip.minDocks,
    count: (station) => station.docks,
    open: (station) => station.returning,
    unit: ['open dock', 'open docks'],
    none: 'has no open docks',
    closed: "isn't taking bikes back right now",
    role: 'dropoff',
    few: 'Few docks left',
    noneTitle: 'No open docks',
  },
};

export function stationCount(mode: StationMode, station: Station): string {
  const { count, unit } = words[mode];
  return formatCount(count(station), ...unit);
}

function availability(mode: StationMode, station: Station): string {
  const word = words[mode];
  if (!word.open(station)) {
    return word.closed;
  }
  return word.count(station) === 0 ? word.none : `has ${stationCount(mode, station)}`;
}

function empty(mode: StationMode, station: Station): boolean {
  return !words[mode].open(station) || words[mode].count(station) === 0;
}

function extraWalk(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return minutes <= 0 ? 'about the same walking' : `about ${minutes} min more walking`;
}

export function overline(trip: ActiveTrip): string {
  switch (trip.phase) {
    case TripPhase.WalkToPickup:
      return `LEG 1 OF 3 · WALK TO ${trip.replaced.pickup ? 'NEW PICKUP' : 'PICKUP'}`;
    case TripPhase.Ride:
      return `LEG 2 OF 3 · RIDE TO ${trip.replaced.dropoff ? 'NEW DROPOFF' : 'DROPOFF'}`;
    case TripPhase.WalkToDestination:
      return `LEG 3 OF 3 · WALK TO ${trip.request.destination.label.toUpperCase()}`;
    case TripPhase.Arrived:
      return 'ARRIVED';
  }
}

/** How fresh the count beside a station is; "re-checked" only follows a good answer. */
export function checkPhrase(check: StationCheck | null, now: number): string | null {
  if (!check) {
    return null;
  }
  switch (check.status) {
    case CheckStatus.Ok:
    case CheckStatus.Low:
      return check.checkedAt === null
        ? null
        : `re-checked ${formatAge(Math.max(0, now - check.checkedAt) / 1000)}`;
    case CheckStatus.Stale:
      return 'data may be outdated';
    case CheckStatus.Failed:
      return "couldn't recheck";
  }
}

export function noticeCopy(notice: TripNotice, trip: ActiveTrip): Copy {
  switch (notice.kind) {
    case NoticeKind.RidingConfirmed:
      return {
        title: "Welcome back — you're riding",
        body: `Your dock is still free: ${trip.dropoff.name} has ${stationCount(StationMode.Dropoff, trip.dropoff)}, checked just now.`,
      };

    case NoticeKind.StationChanged: {
      const { mode, previousName, extraWalkSeconds } = notice;
      const station = words[mode].station(trip);
      const count = stationCount(mode, station);
      return mode === StationMode.Dropoff
        ? {
            title: 'Dropoff changed',
            body: `${previousName} filled up. New dropoff: ${station.name}, ${count}, ${extraWalk(extraWalkSeconds)}.`,
          }
        : {
            title: 'Pickup changed',
            body: `${previousName} ran low on bikes. New pickup: ${station.name}, ${count}, ${formatMinutes(trip.legs[0].durationSeconds)} walk.`,
          };
    }

    case NoticeKind.ReplacementProposed: {
      const { mode, replacement } = notice;
      const station = words[mode].station(trip);
      return {
        title: `Switch ${words[mode].role}?`,
        body: `${station.name} ${availability(mode, station)}. ${replacement.station.name} has ${stationCount(mode, replacement.station)}, ${extraWalk(replacement.extraWalkSeconds)}.`,
      };
    }

    case NoticeKind.NoReplacement: {
      const { mode, lookupFailed } = notice;
      const word = words[mode];
      const station = word.station(trip);
      const reason = lookupFailed
        ? ". ChiDock couldn't look for another station and will try again when you come back to the app."
        : `, and no other station nearby has ${word.min(trip)} or more ${word.unit[1]}.`;
      return {
        title: empty(mode, station) ? word.noneTitle : word.few,
        body: `${station.name} ${availability(mode, station)}${reason}`,
      };
    }
  }
}

/** The warning that stays up while the station on the current leg is low, stale, or unchecked. */
export function warningCopy(trip: ActiveTrip, now: number): Copy | null {
  const mode =
    trip.phase === TripPhase.WalkToPickup
      ? StationMode.Pickup
      : trip.phase === TripPhase.Ride
        ? StationMode.Dropoff
        : null;
  const check = mode ? trip.checks[mode] : null;
  if (!mode || !check || check.status === CheckStatus.Ok) {
    return null;
  }
  const word = words[mode];
  const station = word.station(trip);
  const age =
    check.checkedAt === null ? null : formatAge(Math.max(0, now - check.checkedAt) / 1000);

  switch (check.status) {
    case CheckStatus.Low:
      return {
        title: empty(mode, station)
          ? `${word.noneTitle} at your ${word.role}`
          : `${word.few.replace(' left', '')} at your ${word.role}`,
        body: `${station.name} ${availability(mode, station)}${age ? `, checked ${age}` : ''}.`,
      };
    case CheckStatus.Stale:
      return {
        title: 'Station data may be outdated',
        body: `${station.name} last showed ${stationCount(mode, station)}.`,
      };
    case CheckStatus.Failed:
      return {
        title: `Couldn't recheck your ${word.role}`,
        body: `${station.name} had ${stationCount(mode, station)} ${age ?? 'when you planned this trip'}.`,
      };
  }
}
