import { DistanceUnit } from '@/types/distanceUnit';

const METERS_PER_YARD = 0.9144;
const YARDS_PER_MILE = 1760;
// 0.1 mi, the shortest distance miles can show, is 176 yd.
const YARDS_LIMIT = 180;

const formatters: Record<DistanceUnit, (meters: number) => string> = {
  [DistanceUnit.Imperial]: (meters) => {
    const roundedYards = Math.max(10, Math.round(meters / METERS_PER_YARD / 10) * 10);
    if (roundedYards < YARDS_LIMIT) {
      return `${roundedYards} yd`;
    }
    return `${(roundedYards / YARDS_PER_MILE).toFixed(1)} mi`;
  },
  [DistanceUnit.Metric]: (meters) => {
    const roundedMeters = Math.max(10, Math.round(meters / 10) * 10);
    if (roundedMeters < 1000) {
      return `${roundedMeters} m`;
    }
    return `${(roundedMeters / 1000).toFixed(1)} km`;
  },
};

export function formatDistance(meters: number, unit: DistanceUnit): string {
  return formatters[unit](meters);
}
