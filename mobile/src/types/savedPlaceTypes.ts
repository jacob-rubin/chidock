import type { SavedPlace } from './savedPlace';

export enum SavedPlaceNameError {
  Empty = 'empty',
  TooLong = 'too_long',
}

export interface SavedDestination {
  id: string;
  name: string;
  place: SavedPlace;
  /** ISO time. */
  createdAt: string;
}
