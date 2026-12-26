import { LOOP } from '@/constants';
import type { PlaceDetails } from '@/types/placeDetails';
import { toPlaceDetails } from '@/utils/search/recentPlaces';
import { api } from './client';

/** Biasing this to the rider could make a saved address open somewhere else. */
export async function findTypedAddress(text: string): Promise<PlaceDetails | null> {
  const [first] = await api.searchPlaces({ query: text, near: LOOP });
  return first ? { ...toPlaceDetails(first), typed: text } : null;
}
