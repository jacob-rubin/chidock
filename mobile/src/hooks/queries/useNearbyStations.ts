import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import type { LatLng } from '@chidock/shared/mobile';
import { api } from '@/services/api/client';
import { StationMode } from '@/services/api/types';
import { roundLatLng } from '@/utils/geo/roundLatLng';

const REFRESH_MS = 60_000;
const NEARBY_LIMIT = 20;

export function useNearbyStations(center: LatLng | null) {
  const focused = useIsFocused();
  const at = center ? roundLatLng(center) : null;

  return useQuery({
    queryKey: ['nearby', at?.lat ?? null, at?.lng ?? null],
    queryFn: at
      ? () => api.nearbyStations({ at, mode: StationMode.Pickup, min: 0, limit: NEARBY_LIMIT })
      : skipToken,
    placeholderData: keepPreviousData,
    refetchInterval: focused ? REFRESH_MS : false,
    refetchOnWindowFocus: 'always',
  });
}
