import type { ActiveTrip } from '@/types/trip/tripTypes';
import type { JourneyRequest } from '@/types/journeyTypes';
import { startTrip } from '@/utils/trip/tripMachine';
import { fromMyLocation, okTrip } from './trip';

export const TRIP_STARTED_AT = Date.parse('2026-11-26T14:32:00Z');

/** The design's trip on its first walk, from the rider's location to Work. */
export function activeTrip(
  overrides: Partial<ActiveTrip> = {},
  request: JourneyRequest = fromMyLocation(),
): ActiveTrip {
  const started = startTrip(
    { trip: okTrip(), minBikes: 2, minDocks: 2, plannedAt: new Date(TRIP_STARTED_AT) },
    request,
    TRIP_STARTED_AT,
  );
  if (!started) {
    throw new Error('the fixture trip did not start');
  }
  return { ...started.trip, ...overrides };
}
