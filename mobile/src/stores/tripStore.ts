import { create } from 'zustand';
import {
  TripPhase,
  type ActiveTrip,
  type TripEffect,
  type TripEvent,
} from '@/types/trip/tripTypes';
import { reduceTrip } from '@/utils/trip/tripMachine';

interface TripState {
  trip: ActiveTrip | null;
  begin: (trip: ActiveTrip) => void;
  /** Applies one event and returns the effects the caller must run. */
  dispatch: (event: TripEvent) => TripEffect[];
  clear: () => void;
}

/** The trip being followed; it persists through the trip controller, not Zustand middleware. */
export const useTripStore = create<TripState>()((set, get) => ({
  trip: null,
  begin: (trip) => set({ trip }),
  dispatch: (event) => {
    const { trip } = get();
    if (!trip) {
      return [];
    }
    const step = reduceTrip(trip, event);
    if (step.trip !== trip) {
      set({ trip: step.trip });
    }
    return step.effects;
  },
  clear: () => set({ trip: null }),
}));

export const useActiveTrip = (): ActiveTrip | null => useTripStore((state) => state.trip);

/** True while trip mode follows the rider, so location runs at navigation accuracy. */
export const useFollowingRider = (): boolean =>
  useTripStore((state) => state.trip !== null && state.trip.phase !== TripPhase.Arrived);
