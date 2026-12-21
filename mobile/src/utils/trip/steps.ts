import type { TripLeg } from '@/services/api/types';
import {
  StepRowIcon,
  StepRowState,
  TripPhase,
  type StepRow,
  type WindowRow,
} from '@/types/trip/tripTypes';

export interface StopNames {
  pickup: string;
  dropoff: string;
  destination: string;
}

const WINDOW_SIZE = 3;

// Apple Maps steps carry no maneuver type, so the arrow comes from the wording.
const RIGHT = /\b(turn|slight|sharp|bear|keep) right\b/i;
const LEFT = /\b(turn|slight|sharp|bear|keep) left\b/i;
const ARRIVAL = /(?:the|your) destination is on your (left|right)\.?$/i;

type LegPhase = Exclude<TripPhase, TripPhase.Arrived>;

interface Arrival {
  subject: (names: StopNames) => string;
  icon: StepRowIcon;
  fallback: (names: StopNames) => string;
}

const arrivals: Record<LegPhase, Arrival> = {
  [TripPhase.WalkToPickup]: {
    subject: () => 'Station',
    icon: StepRowIcon.Pin,
    fallback: ({ pickup }) => `Arrive at ${pickup}`,
  },
  [TripPhase.Ride]: {
    subject: () => 'Dock',
    icon: StepRowIcon.Dock,
    fallback: ({ dropoff }) => `Dock at ${dropoff}`,
  },
  [TripPhase.WalkToDestination]: {
    subject: ({ destination }) => destination,
    icon: StepRowIcon.Pin,
    fallback: ({ destination }) => `Arrive at ${destination}`,
  },
};

export function maneuverFor(instruction: string): StepRowIcon {
  if (RIGHT.test(instruction)) {
    return StepRowIcon.TurnRight;
  }
  if (LEFT.test(instruction)) {
    return StepRowIcon.TurnLeft;
  }
  return StepRowIcon.Straight;
}

function row(text: string, icon: StepRowIcon, pathIndex: number, distanceMeters: number): StepRow {
  return {
    text,
    icon,
    pathIndex,
    distanceMeters: distanceMeters > 0 ? distanceMeters : null,
    detail: null,
  };
}

/** Apple's steps as the panel lists them, with "the destination" replaced by the stop's name. */
export function displaySteps(
  leg: TripLeg,
  phase: LegPhase,
  names: StopNames,
  dropoffDocks: number,
): StepRow[] {
  const arrival = arrivals[phase];
  let arrived = false;

  const rows = leg.steps
    .filter(({ instruction }) => instruction.trim() !== '')
    .map(({ instruction, distanceMeters, pathIndex }) => {
      const text = instruction.trim();
      const match = ARRIVAL.exec(text);
      if (!match) {
        return row(text, maneuverFor(text), pathIndex, distanceMeters);
      }
      arrived = true;
      const sentence = `${arrival.subject(names)} is on your ${match[1]!.toLowerCase()}`;
      const before = text.slice(0, match.index).replace(/[\s,.;]+$/, '');
      return before
        ? row(`${before} · ${sentence}`, maneuverFor(before), pathIndex, distanceMeters)
        : row(sentence, arrival.icon, pathIndex, distanceMeters);
    });

  if (!arrived) {
    rows.push(row(arrival.fallback(names), arrival.icon, leg.polyline.length - 1, 0));
  }
  if (phase === TripPhase.WalkToDestination) {
    rows.unshift({
      ...row(`Dock at ${names.dropoff}`, StepRowIcon.Dock, -1, 0),
      detail: `${dropoffDocks} open`,
    });
  }
  return rows;
}

export function currentRowIndex(rows: readonly StepRow[], segmentIndex: number): number {
  let current = 0;
  rows.forEach(({ pathIndex }, index) => {
    if (pathIndex <= segmentIndex) {
      current = index;
    }
  });
  return current;
}

export function stepWindow(rows: readonly StepRow[], currentIndex: number): WindowRow[] {
  const first = Math.max(0, currentIndex - 1);
  return rows.slice(first, first + WINDOW_SIZE).map((step, offset) => {
    const index = first + offset;
    const state =
      index < currentIndex
        ? StepRowState.Done
        : index === currentIndex
          ? StepRowState.Current
          : StepRowState.Next;
    return { ...step, state };
  });
}
