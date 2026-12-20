import type { LatLng } from '@chidock/shared/mobile';

export enum CommuteNameError {
  Empty = 'empty',
  TooLong = 'too_long',
}

export enum CommuteIcon {
  Home = 'home',
  Work = 'work',
  Place = 'place',
}

export interface SavedPlace extends LatLng {
  label: string;
  detail: string | null;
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
  /** placeName is null when the start was the current location. */
  origin: { placeName: string | null; detail: string | null } & LatLng;
  destination: { placeName: string; detail: string | null } & LatLng;
}
