import type { LatLng } from '@chidock/shared/mobile';
import { useMemo } from 'react';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { useRecentPlaces } from '@/stores/recentPlacesStore';
import type { SavedPlace } from '@/types/savedPlace';
import { excludeRecentPlaces, filterRecentPlaces, toSavedPlace } from '@/utils/search/recentPlaces';

const NO_PLACES: SavedPlace[] = [];

/** What Search and Plan list for the typed text. The map numbers `listed` in the same order. */
export function usePlaceList(text: string, near: LatLng) {
  const search = usePlaceSearch(text, near);
  const saved = useRecentPlaces();
  const recent = useMemo(() => filterRecentPlaces(saved, text), [saved, text]);

  // Placeholder data belongs to the previous query.
  const found = search.isEnabled && !search.isPlaceholderData ? search.data : undefined;
  const results = useMemo(
    () => (found ? excludeRecentPlaces(found.map(toSavedPlace), recent) : NO_PLACES),
    [found, recent],
  );
  const listed = useMemo(() => [...recent, ...results], [recent, results]);

  return { search, recent, results, listed };
}

export type PlaceList = ReturnType<typeof usePlaceList>;
