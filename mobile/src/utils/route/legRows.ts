import { LegKind, type Trip, type TripLeg } from '@/services/api/types';
import {
  formatClock,
  formatCount,
  formatDistance,
  formatMinutes,
  type FormatClockOptions,
} from '@/utils/format';
import { DistanceUnit } from '@/types/distanceUnit';
import type { JourneyRequest } from '@/types/journeyTypes';

export interface LegRow {
  kind: LegKind;
  title: string;
  subtitle: string;
  /** Clock time the leg starts, without AM or PM: "8:35". */
  startsAt: string;
  leg: TripLeg;
}

export interface LegRows {
  rows: LegRow[];
  /** "8:46 AM". */
  arrival: string;
}

/** "8:35": the route rows sit under a header that already says AM or PM. */
function shortClock(date: Date, options?: FormatClockOptions): string {
  return new Intl.DateTimeFormat(options?.locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: options?.timeZone,
  })
    .formatToParts(date)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();
}

function rowText(
  leg: TripLeg,
  index: number,
  legs: readonly TripLeg[],
  { pickup, dropoff }: Trip,
  request: JourneyRequest,
): { title: string; extra: string | null } {
  if (leg.kind === LegKind.Ride) {
    return {
      title: `Ride to ${dropoff?.name ?? request.destination.label}`,
      extra: dropoff ? formatCount(dropoff.docks, 'open dock', 'open docks') : null,
    };
  }
  if (index === legs.length - 1 || !pickup) {
    return { title: `Walk to ${request.destination.label}`, extra: null };
  }
  return { title: `Walk to ${pickup.name}`, extra: formatCount(pickup.bikes, 'bike', 'bikes') };
}

/** Rows for walk, ride, walk, timed from when the rider planned the trip. */
export function legRows(
  trip: Trip,
  request: JourneyRequest,
  now: Date,
  unit: DistanceUnit,
  clock?: FormatClockOptions,
): LegRows {
  let startMs = now.getTime();
  const rows = trip.legs.map((leg, index, legs): LegRow => {
    const { title, extra } = rowText(leg, index, legs, trip, request);
    const row: LegRow = {
      kind: leg.kind as LegKind,
      title,
      subtitle: [
        formatMinutes(leg.durationSeconds),
        formatDistance(leg.distanceMeters, unit),
        extra,
      ]
        .filter((part) => part !== null)
        .join(' · '),
      startsAt: shortClock(new Date(startMs), clock),
      leg,
    };
    startMs += leg.durationSeconds * 1000;
    return row;
  });
  const arrival = formatClock(new Date(now.getTime() + trip.totals.durationSeconds * 1000), clock);
  return { rows, arrival };
}
