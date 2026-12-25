import type { Trip } from '@/services/api/types';
import type { PlaceDetails } from './placeDetails';

export enum OriginKind {
  CurrentLocation = 'current_location',
  Place = 'place',
  Commute = 'commute',
}

export type JourneyEndpoint = PlaceDetails;

export interface JourneyRequest {
  origin: JourneyEndpoint & { kind: OriginKind };
  destination: JourneyEndpoint;
  commuteId: string | null;
}

export interface SelectedTrip {
  trip: Trip;
  minBikes: number;
  minDocks: number;
  plannedAt: Date;
}
