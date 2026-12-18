import type { SavedPlace } from '@/types/commuteTypes';

/** The API accepts 2 to 100 characters. */
export const MIN_QUERY_LENGTH = 2;

export function matchSavedPlaces(places: readonly SavedPlace[], query: string): SavedPlace[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...places];
  }
  return places.filter(
    ({ label, detail }) =>
      label.toLowerCase().includes(needle) || (detail?.toLowerCase().includes(needle) ?? false),
  );
}
