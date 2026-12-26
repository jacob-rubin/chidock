import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { api } from '@/services/api/client';
import { useRecentPlaceIds, useRecentPlacesStore } from '@/stores/recentPlacesStore';
import type { PlaceDetails } from '@/types/placeDetails';
import { toPlaceDetails } from '@/utils/search/recentPlaces';

const LOOKUP_CACHE_MS = 5 * 60_000;

export function useRecentPlaces(): PlaceDetails[] {
  const ids = useRecentPlaceIds();
  // Release builds create this store when Search first opens, so its IDs can arrive after it does.
  const loaded = useHydrated(useRecentPlacesStore);
  const [opened, setOpened] = useState<string[] | null>(null);
  if (loaded && opened === null) setOpened(ids);
  const { data } = useQuery({
    queryKey: ['recentPlaces', opened],
    queryFn: () => api.lookupPlaces(opened ?? []),
    enabled: opened !== null && opened.length > 0,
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
