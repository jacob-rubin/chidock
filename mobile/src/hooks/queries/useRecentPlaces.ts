import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '@/services/api/client';
import { useRecentPlaceIds } from '@/stores/recentPlacesStore';
import type { PlaceDetails } from '@/types/placeDetails';
import { toPlaceDetails } from '@/utils/search/recentPlaces';

const LOOKUP_CACHE_MS = 5 * 60_000;

/** The recent places with their current details. Empty until they load, and when they can't. */
export function useRecentPlaces(): PlaceDetails[] {
  const ids = useRecentPlaceIds();
  // One lookup per visit. Deleting a place only filters the answer.
  const [opened] = useState(ids);
  const { data } = useQuery({
    queryKey: ['recentPlaces', opened],
    queryFn: () => api.lookupPlaces(opened),
    enabled: opened.length > 0,
    // Recents are a shortcut, so a failure hides them right away and typing still works.
    retry: false,
    staleTime: LOOKUP_CACHE_MS,
  });

  return useMemo(
    () =>
      ids.flatMap((id) => {
        const place = data?.find((found) => found.id === id);
        return place ? [toPlaceDetails(place)] : [];
      }),
    [ids, data],
  );
}
