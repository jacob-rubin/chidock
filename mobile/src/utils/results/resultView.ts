import { haversineMeters, NEAR_RADIUS_METERS, type LatLng } from '@chidock/shared/mobile';
import { SelectionWarning, TripOutcome, type Trip } from '@/services/api/types';
import { compassDirection, type CompassDirection } from '@/utils/geo/compassDirection';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';

export enum ResultViewKind {
  Ready = 'ready',
  Warning = 'warning',
  WalkInstead = 'walk_instead',
  DestinationOutside = 'destination_outside',
  OriginOutside = 'origin_outside',
}

export interface CommuteAway {
  distanceMeters: number;
  /** From the commute's start toward the rider. */
  direction: CompassDirection;
}

export interface ResultView {
  kind: ResultViewKind;
  commuteAway: CommuteAway | null;
}

export interface WarningContext {
  minBikes: number;
  minDocks: number;
  destinationLabel: string;
}

export interface WarningCopy {
  lead: string;
  rest: string;
}

const kindByOutcome: Record<TripOutcome, (trip: Trip) => ResultViewKind> = {
  [TripOutcome.Ok]: ({ warnings }) =>
    warnings.length > 0 ? ResultViewKind.Warning : ResultViewKind.Ready,
  [TripOutcome.WalkInstead]: () => ResultViewKind.WalkInstead,
  [TripOutcome.DestinationOutsideServiceArea]: () => ResultViewKind.DestinationOutside,
  [TripOutcome.OriginOutsideServiceArea]: () => ResultViewKind.OriginOutside,
};

// Within a 5-minute walk the rider can still walk to the commute's pickup as planned.
function commuteAwayFrom(request: JourneyRequest, position: LatLng | null): CommuteAway | null {
  if (request.origin.kind !== OriginKind.Commute || !position) {
    return null;
  }
  const distanceMeters = haversineMeters(request.origin, position);
  if (distanceMeters <= NEAR_RADIUS_METERS) {
    return null;
  }
  return { distanceMeters, direction: compassDirection(request.origin, position) };
}

export function resultViewFor(
  trip: Trip,
  request: JourneyRequest,
  position: LatLng | null,
): ResultView {
  return {
    kind: kindByOutcome[trip.outcome as TripOutcome](trip),
    commuteAway: commuteAwayFrom(request, position),
  };
}

// LOW_AVAILABILITY_*: the best station within 400 m is below the minimum.
// FAR_*: the nearest station that meets the minimum is beyond 400 m.
const copyByWarning: Record<SelectionWarning, (context: WarningContext) => WarningCopy> = {
  [SelectionWarning.LowAvailabilityPickup]: ({ minBikes }) => ({
    lead: 'Few bikes nearby.',
    rest: `No station within a 5-min walk has ${minBikes} or more. This one has the most.`,
  }),
  [SelectionWarning.FarPickup]: ({ minBikes }) => ({
    lead: 'No bikes close by.',
    rest: `No station within a 5-min walk has ${minBikes} or more. This is the closest that does.`,
  }),
  [SelectionWarning.LowAvailabilityDropoff]: ({ minDocks, destinationLabel }) => ({
    lead: `Few open docks near ${destinationLabel}.`,
    rest: `No station within a 5-min walk has ${minDocks} or more open. This one has the most.`,
  }),
  [SelectionWarning.FarDropoff]: ({ minDocks, destinationLabel }) => ({
    lead: 'No open docks close by.',
    rest: `No station within a 5-min walk of ${destinationLabel} has ${minDocks} or more open. This is the closest that does.`,
  }),
};

export function warningCopy(warning: SelectionWarning, context: WarningContext): WarningCopy {
  return copyByWarning[warning](context);
}
