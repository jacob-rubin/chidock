import type { LatLng } from '@chidock/shared/mobile';
import { useMemo } from 'react';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { useRecentPlaces } from '@/hooks/queries/useRecentPlaces';
import type { PlaceDetails } from '@/types/placeDetails';
import {
  excludeRecentPlaces,
  filterRecentPlaces,
  toPlaceDetails,
} from '@/utils/search/recentPlaces';

const NO_PLACES: PlaceDetails[] = [];

/** What Search and Plan list for the typed text. The map numbers `listed` in the same order. */
export function usePlaceList(text: string, near: LatLng) {
  const search = usePlaceSearch(text, near);
  const saved = useRecentPlaces();
  const recent = useMemo(() => filterRecentPlaces(saved, text), [saved, text]);

  // Placeholder data belongs to the previous query.
  const found = search.isEnabled && !search.isPlaceholderData ? search.data : undefined;
  const results = useMemo(
    () =>
      found
        ? excludeRecentPlaces(found.map(toPlaceDetails), recent).map((place) =>
            place.id ? place : { ...place, typed: text.trim() },
          )
        : NO_PLACES,
    [found, recent, text],
  );
  const listed = useMemo(() => [...recent, ...results], [recent, results]);

  return { search, recent, results, listed };
}

export type PlaceList = ReturnType<typeof usePlaceList>;
