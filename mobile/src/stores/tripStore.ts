import type { LatLng } from '@chidock/shared/mobile';
import { create } from 'zustand';
import {
  TripPhase,
  TripEventType,
  type ActiveTrip,
  type TripEffect,
  type TripEvent,
} from '@/types/trip/tripTypes';
import { reduceTrip } from '@/utils/trip/tripMachine';

interface TripState {
  session: symbol;
  guidancePosition: LatLng | null;
  trip: ActiveTrip | null;
  begin: (trip: ActiveTrip) => void;
  /** Applies one event and returns the effects the caller must run. */
  dispatch: (event: TripEvent) => TripEffect[];
  clear: () => void;
}

function newSession(trip: ActiveTrip | null) {
  return { trip, session: Symbol(), guidancePosition: null };
}

/** The trip being followed; it persists through the trip controller, not Zustand middleware. */
export const useTripStore = create<TripState>()((set, get) => ({
  ...newSession(null),
  begin: (trip) => set(newSession(trip)),
  dispatch: (event) => {
    const { trip } = get();
    if (!trip) {
      return [];
    }
    const step = reduceTrip(trip, event);
    if (
      (event.type === TripEventType.PositionUpdated || event.type === TripEventType.Foregrounded) &&
      event.position
    ) {
      set({ trip: step.trip, guidancePosition: event.position });
    } else if (step.trip !== trip) {
      set({ trip: step.trip });
    }
    return step.effects;
  },
  clear: () => set(newSession(null)),
}));

export const useActiveTrip = (): ActiveTrip | null => useTripStore((state) => state.trip);

/** True while trip mode follows the rider, so location runs at navigation accuracy. */
export const useFollowingRider = (): boolean =>
  useTripStore((state) => state.trip !== null && state.trip.phase !== TripPhase.Arrived);
