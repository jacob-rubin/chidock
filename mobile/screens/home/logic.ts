import { haversineMeters, NEAR_RADIUS_METERS, type LatLng } from '@chidock/shared/mobile';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useApi } from '@/lib/api/ApiProvider';
import type { SnapshotAge } from '@/lib/api/snapshotStatus';
import { StationMode, type Station } from '@/lib/api/types';
import { formatAge } from '@/lib/format';
import { roundLatLng } from '@/lib/location/round';
import { MarkerTone } from '@/components/map/scene';

const REFRESH_MS = 60_000;
const NEARBY_LIMIT = 20;

export interface Summary {
  title: string;
  subtitle: string;
  showClock: boolean;
}

export interface SummaryInput {
  stations: readonly Pick<Station, 'lat' | 'lng' | 'bikes'>[];
  position: LatLng | null;
  minBikes: number;
  snapshotAge: SnapshotAge | null;
}

export function markerTone(
  station: Pick<Station, 'bikes'>,
  minBikes: number,
  stale: boolean,
): MarkerTone {
  return stale || station.bikes < minBikes ? MarkerTone.Muted : MarkerTone.Normal;
}

function summaryTitle(count: number): string {
  if (count === 0) {
    return 'No stations with bikes nearby';
  }
  return count === 1 ? '1 station with bikes nearby' : `${count} stations with bikes nearby`;
}

/** Null without a position: "nearby" means near the rider, not near the Loop. */
export function summaryFor({
  stations,
  position,
  minBikes,
  snapshotAge,
}: SummaryInput): Summary | null {
  if (!position || !snapshotAge) {
    return null;
  }
  if (snapshotAge.stale) {
    return {
      title: 'Counts shown in gray',
      subtitle: 'Check the dock before you rely on them',
      showClock: false,
    };
  }
  const count = stations.filter(
    (station) =>
      station.bikes >= minBikes && haversineMeters(position, station) <= NEAR_RADIUS_METERS,
  ).length;
  return {
    title: summaryTitle(count),
    subtitle: `Within a 5-min walk · updated ${formatAge(snapshotAge.ageSeconds)}`,
    showClock: true,
  };
}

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
