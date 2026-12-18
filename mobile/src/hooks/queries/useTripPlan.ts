import { roundLatLng } from '@/utils/geo/roundLatLng';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useApi } from '@/hooks/useApi';
import type { Trip } from '@/services/api/types';
import type { JourneyRequest } from '@/types/journeyTypes';

const STALE_TIME_MS = 60_000;

/** One /v1/trip answer per trip; it does not change on its own while the rider reads it. */
export function useTripPlan(
  request: JourneyRequest,
  minBikes: number,
  minDocks: number,
): UseQueryResult<Trip> {
  const api = useApi();
  const from = roundLatLng(request.origin, 5);
  const to = roundLatLng(request.destination, 5);

  return useQuery({
    queryKey: ['trip', from.lat, from.lng, to.lat, to.lng, minBikes, minDocks],
    queryFn: () => api.trip({ from, to, minBikes, minDocks }),
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}
