import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { TripLeg } from '@/services/api/types';

type Point = readonly [number, number];

const METERS_PER_DEGREE_LAT = 111_320;

export interface Projection {
  /** The polyline segment the rider is nearest, from point segmentIndex to the next. */
  segmentIndex: number;
  alongMeters: number;
  offRouteMeters: number;
}

export interface LegProgress extends Projection {
  cumulative: number[];
  lengthMeters: number;
  fraction: number;
  remainingMeters: number;
  remainingSeconds: number;
}

function toLatLng([lat, lng]: Point): LatLng {
  return { lat, lng };
}

export function cumulativeMeters(polyline: readonly Point[]): number[] {
  const totals = polyline.length > 0 ? [0] : [];
  for (let index = 1; index < polyline.length; index++) {
    const segment = haversineMeters(toLatLng(polyline[index - 1]!), toLatLng(polyline[index]!));
    totals.push(totals[index - 1]! + segment);
  }
  return totals;
}

/** Nearest point on the line, using a flat projection around the rider (fine at street scale). */
export function projectOnPolyline(position: LatLng, polyline: readonly Point[]): Projection {
  const metersPerDegreeLng = METERS_PER_DEGREE_LAT * Math.cos((position.lat * Math.PI) / 180);
  const local = ([lat, lng]: Point) => ({
    x: (lng - position.lng) * metersPerDegreeLng,
    y: (lat - position.lat) * METERS_PER_DEGREE_LAT,
  });

  const first = polyline[0];
  if (!first) {
    return { segmentIndex: 0, alongMeters: 0, offRouteMeters: 0 };
  }
  if (polyline.length === 1) {
    const { x, y } = local(first);
    return { segmentIndex: 0, alongMeters: 0, offRouteMeters: Math.hypot(x, y) };
  }

  const cumulative = cumulativeMeters(polyline);
  let best: Projection = { segmentIndex: 0, alongMeters: 0, offRouteMeters: Infinity };
  for (let index = 0; index < polyline.length - 1; index++) {
    const a = local(polyline[index]!);
    const b = local(polyline[index + 1]!);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t =
      lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / lengthSquared));
    const offRouteMeters = Math.hypot(a.x + t * dx, a.y + t * dy);
    // A rider standing on a corner has reached the next segment, where the next instruction starts.
    if (offRouteMeters <= best.offRouteMeters + 1e-9) {
      const segmentMeters = cumulative[index + 1]! - cumulative[index]!;
      best = {
        segmentIndex: index,
        alongMeters: cumulative[index]! + t * segmentMeters,
        offRouteMeters,
      };
    }
  }
  return best;
}

/** Distance from the rider to where the next row starts, or to the leg's end when there is none. */
export function distanceToNextRow(
  cumulative: readonly number[],
  nextPathIndex: number | null,
  alongMeters: number,
): number {
  const end = cumulative.at(-1) ?? 0;
  const target =
    nextPathIndex === null
      ? end
      : (cumulative[Math.min(Math.max(0, nextPathIndex), cumulative.length - 1)] ?? end);
  return Math.max(0, target - alongMeters);
}

export function remainingSeconds(leg: TripLeg, alongMeters: number, lengthMeters: number): number {
  if (lengthMeters <= 0) {
    return 0;
  }
  return leg.durationSeconds * Math.max(0, 1 - alongMeters / lengthMeters);
}

export function legProgress(leg: TripLeg, position: LatLng | null): LegProgress {
  const cumulative = cumulativeMeters(leg.polyline);
  const lengthMeters = cumulative.at(-1) ?? 0;
  const projection = position
    ? projectOnPolyline(position, leg.polyline)
    : { segmentIndex: 0, alongMeters: 0, offRouteMeters: 0 };
  const { alongMeters } = projection;
  return {
    ...projection,
    cumulative,
    lengthMeters,
    fraction: lengthMeters > 0 ? Math.min(1, alongMeters / lengthMeters) : 0,
    remainingMeters: Math.max(0, lengthMeters - alongMeters),
    remainingSeconds: remainingSeconds(leg, alongMeters, lengthMeters),
  };
}
