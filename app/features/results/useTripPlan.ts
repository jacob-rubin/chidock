import type { LatLng } from '@chidock/shared/mobile';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useApi } from '@/lib/api/ApiProvider';
import type { Trip } from '@/lib/api/types';
import type { JourneyRequest } from '@/lib/journey/journey';

const STALE_TIME_MS = 60_000;

// About 1 m: GPS jitter between two opens of the same trip reuses the cached answer.
function round({ lat, lng }: LatLng): LatLng {
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

/** One /v1/trip answer per trip; it does not change on its own while the rider reads it. */
export function useTripPlan(
  request: JourneyRequest,
  minBikes: number,
  minDocks: number,
): UseQueryResult<Trip> {
  const api = useApi();
  const from = round(request.origin);
  const to = round(request.destination);

  return useQuery({
    queryKey: ['trip', from.lat, from.lng, to.lat, to.lng, minBikes, minDocks],
    queryFn: () => api.trip({ from, to, minBikes, minDocks }),
    staleTime: STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}
