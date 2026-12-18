import { haversineMeters, NEAR_RADIUS_METERS, type LatLng } from '@chidock/shared/mobile';
import type { SnapshotAge } from '@/services/api/snapshotStatus';
import type { Station } from '@/services/api/types';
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
