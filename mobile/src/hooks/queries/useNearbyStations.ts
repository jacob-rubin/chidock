import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import type { LatLng } from '@chidock/shared/mobile';
import { useApi } from '@/hooks/useApi';
import { StationMode } from '@/services/api/types';
import { roundLatLng } from '@/utils/geo/roundLatLng';

const REFRESH_MS = 60_000;
const NEARBY_LIMIT = 20;

/** The empty-station markers the design shows can't be drawn: the API returns only stations with min ≥ 1. */
export function useNearbyStations(center: LatLng) {
  const api = useApi();
  const focused = useIsFocused();
  const at = roundLatLng(center);

  return useQuery({
    queryKey: ['nearby', at.lat, at.lng],
    queryFn: () =>
      api.nearbyStations({ at, mode: StationMode.Pickup, min: 1, limit: NEARBY_LIMIT }),
    refetchInterval: focused ? REFRESH_MS : false,
    refetchOnWindowFocus: 'always',
  });
}
