import { create } from 'zustand';
import type { Trip } from '@/lib/api/types';
import type { JourneyRequest } from '@/lib/journey/journey';

export interface SelectedTrip {
  request: JourneyRequest;
  trip: Trip;
  minBikes: number;
  minDocks: number;
  plannedAt: Date;
}

export interface SelectedTripState {
  selected: SelectedTrip | null;
  select: (selected: SelectedTrip) => void;
  clear: () => void;
}

/** The trip behind "See route"; the route screen and trip mode read it. In memory only. */
export const useSelectedTrip = create<SelectedTripState>()((set) => ({
  selected: null,
  select: (selected) => set({ selected }),
  clear: () => set({ selected: null }),
}));
