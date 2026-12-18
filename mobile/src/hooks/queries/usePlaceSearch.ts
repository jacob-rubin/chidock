import type { LatLng } from '@chidock/shared/mobile';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useApi } from '@/hooks/useApi';
import { roundLatLng } from '@/utils/geo/roundLatLng';
import { MIN_QUERY_LENGTH } from '@/utils/search/searchLogic';

const PLACE_CACHE_MS = 5 * 60_000;

/** Callers debounce the query; place search is rate-limited per IP. */
export function usePlaceSearch(query: string, near: LatLng) {
  const api = useApi();
  const q = query.trim();
  const at = roundLatLng(near);

  return useQuery({
    queryKey: ['places', q, at.lat, at.lng],
    queryFn: () => api.searchPlaces({ query: q, near: at }),
    enabled: q.length >= MIN_QUERY_LENGTH,
    staleTime: PLACE_CACHE_MS,
    placeholderData: keepPreviousData,
  });
}
