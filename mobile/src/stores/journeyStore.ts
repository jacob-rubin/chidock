import { create } from 'zustand';
import type { JourneyRequest, SelectedTrip } from '@/types/journeyTypes';

interface JourneyState {
  request: JourneyRequest | null;
  selectedTrip: SelectedTrip | null;
  setRequest: (request: JourneyRequest) => void;
  selectTrip: (selected: SelectedTrip) => void;
  clear: () => void;
}

export const useJourney = create<JourneyState>()((set) => ({
  request: null,
  selectedTrip: null,
  setRequest: (request) => set({ request, selectedTrip: null }),
  selectTrip: (selectedTrip) => set({ selectedTrip }),
  clear: () => set({ request: null, selectedTrip: null }),
}));
