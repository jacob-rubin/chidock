import type { LatLng } from '@chidock/shared/mobile';

/**
 * A place as the app shows it. Apple allows its names, addresses and coordinates in memory only,
 * so save a SavedPlace instead.
 */
export interface PlaceDetails extends LatLng {
  /** Apple's Place ID, when it has one. */
  id?: string;
  /** The rider's own words that found it, when it has no Place ID. */
  typed?: string;
  label: string;
  detail: string | null;
}
