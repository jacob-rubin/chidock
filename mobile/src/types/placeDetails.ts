import type { LatLng } from '@chidock/shared/mobile';

/** Apple's names, addresses and coordinates may stay in memory only, so save a SavedPlace instead. */
export interface PlaceDetails extends LatLng {
  id?: string;
  /** The rider's own words, never Apple's, because these are saved. */
  typed?: string;
  label: string;
  detail: string | null;
}
