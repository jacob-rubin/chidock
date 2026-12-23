import type { OriginKind } from './journeyTypes';
import type { SavedPlace } from './savedPlace';

export enum CommuteNameError {
  Empty = 'empty',
  TooLong = 'too_long',
}

export interface Commute {
  id: string;
  name: string;
  origin: SavedPlace;
  destination: SavedPlace;
  /** ISO time. */
  createdAt: string;
}

export interface NewCommute {
  name: string;
  origin: SavedPlace & { kind?: OriginKind };
  destination: SavedPlace;
}
