import { SelectionWarning, TripOutcome, type Trip } from '@/services/api/types';

export enum ResultViewKind {
  Ready = 'ready',
  Warning = 'warning',
  WalkInstead = 'walk_instead',
  DestinationOutside = 'destination_outside',
  OriginOutside = 'origin_outside',
}

export interface ResultView {
  kind: ResultViewKind;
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

export function resultViewFor(trip: Trip): ResultView {
  return { kind: kindByOutcome[trip.outcome as TripOutcome](trip) };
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
