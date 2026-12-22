import { haversineMeters, NEAR_RADIUS_METERS, type LatLng } from '@chidock/shared/mobile';
import type { SnapshotMeta, Station } from '@/services/api/types';
import { formatAge } from '@/utils/format';
import { MarkerTone } from '@/types/mapTypes';

export interface Summary {
  title: string;
  subtitle: string;
  showClock: boolean;
}

export interface SummaryInput {
  stations: readonly Pick<Station, 'lat' | 'lng' | 'bikes'>[];
  position: LatLng | null;
  minBikes: number;
  snapshot: Pick<SnapshotMeta, 'ageSeconds' | 'stale'> | null;
}

const LOADING_SUMMARY: Summary = {
  title: 'Loading nearby stations…',
  subtitle: 'Checking live bike counts',
  showClock: false,
};

export function markerTone(
  station: Pick<Station, 'bikes'>,
  minBikes: number,
  stale: boolean,
): MarkerTone {
  // Empty stays distinct even when stale data grays every other count.
  if (station.bikes === 0) {
    return MarkerTone.Empty;
  }
  return stale || station.bikes < minBikes ? MarkerTone.Muted : MarkerTone.Normal;
}

function summaryTitle(count: number): string {
  if (count === 0) {
    return 'No stations with bikes nearby';
  }
  return count === 1 ? '1 station with bikes nearby' : `${count} stations with bikes nearby`;
}

/** Null once loaded without a position: "nearby" means near the rider, not near the Loop. */
export function summaryFor({
  stations,
  position,
  minBikes,
  snapshot,
}: SummaryInput): Summary | null {
  if (!snapshot) {
    return LOADING_SUMMARY;
  }
  if (!position) {
    return null;
  }
  if (snapshot.stale) {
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
    subtitle: `Within a 5-min walk · updated ${formatAge(snapshot.ageSeconds)}`,
    showClock: true,
  };
}
