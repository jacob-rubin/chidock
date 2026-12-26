import { LOOP } from '@/constants';
import type { PlaceDetails } from '@/types/placeDetails';
import { toPlaceDetails } from '@/utils/search/recentPlaces';
import { api } from './client';

/**
 * Saving and opening a commute must search alike, or a checked address could open somewhere else.
 * So this ignores where the rider is.
 */
export async function findTypedAddress(text: string): Promise<PlaceDetails | null> {
  const [first] = await api.searchPlaces({ query: text, near: LOOP });
  return first ? { ...toPlaceDetails(first), typed: text } : null;
}
