import type { LatLng } from '@chidock/shared/mobile';
import { create } from 'zustand';

export enum OriginKind {
  CurrentLocation = 'current_location',
  Place = 'place',
  Commute = 'commute',
}

export interface JourneyEndpoint {
  label: string;
  detail: string | null;
  lat: number;
  lng: number;
}

export interface JourneyRequest {
  origin: JourneyEndpoint & { kind: OriginKind };
  destination: JourneyEndpoint;
  commuteId: string | null;
}

export interface JourneyState {
  request: JourneyRequest | null;
  setRequest: (request: JourneyRequest) => void;
  clear: () => void;
}

/** In memory only: origins and destinations are never stored. */
export const useJourney = create<JourneyState>()((set) => ({
  request: null,
  setRequest: (request) => set({ request }),
  clear: () => set({ request: null }),
}));

export function currentLocationOrigin({ lat, lng }: LatLng): JourneyRequest['origin'] {
  return { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, lat, lng };
}
