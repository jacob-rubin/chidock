import type { LatLng } from '@chidock/shared/mobile';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/services/api/client';
import { roundLatLng } from '@/utils/geo/roundLatLng';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;
const PLACE_CACHE_MS = 5 * 60_000;

/** Place search is rate-limited per IP, so the hook waits until typing stops. */
export function usePlaceSearch(query: string, near: LatLng) {
  const trimmed = query.trim();
  const [settled, setSettled] = useState(trimmed);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(trimmed), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed]);
  const at = roundLatLng(near);

  return useQuery({
    queryKey: ['places', settled, at.lat, at.lng],
    queryFn: () => api.searchPlaces({ query: settled, near: at }),
    enabled: trimmed === settled && settled.length >= MIN_QUERY_LENGTH,
    staleTime: PLACE_CACHE_MS,
    placeholderData: keepPreviousData,
  });
}
