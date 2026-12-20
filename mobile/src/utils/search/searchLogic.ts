import type { SavedPlace } from '@/types/commuteTypes';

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
