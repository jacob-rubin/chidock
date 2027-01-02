import type { Trip } from '@/services/api/types';
import type { SavedPlace } from './savedPlace';

export enum OriginKind {
  CurrentLocation = 'current_location',
  Place = 'place',
}

export type JourneyEndpoint = SavedPlace;

export interface JourneyRequest {
  origin: JourneyEndpoint & { kind: OriginKind };
  destination: JourneyEndpoint;
}

export interface SelectedTrip {
  trip: Trip;
  minBikes: number;
  minDocks: number;
  plannedAt: Date;
}
