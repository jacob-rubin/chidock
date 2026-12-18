import { StationMode, type Station } from '@/services/api/types';
import { formatAge } from '@/utils/format';

export interface StationCardLines {
  count: number;
  /** The word under the count: "bikes", "open docks". */
  unit: string;
  detail: string;
}

/** "updated 40 s ago": how long since the station itself last reported. */
export function reportAge({ lastReportedAt }: Station, now: Date): string {
  const seconds = Math.max(0, (now.getTime() - Date.parse(lastReportedAt)) / 1000);
  return `updated ${formatAge(seconds)}`;
}

const linesByMode: Record<StationMode, (station: Station, now: Date) => StationCardLines> = {
  // bikes includes e-bikes.
  [StationMode.Pickup]: (station, now) => ({
    count: station.bikes,
    unit: station.bikes === 1 ? 'bike' : 'bikes',
    detail: `${station.bikes - station.ebikes} classic · ${station.ebikes} e-bike · ${reportAge(station, now)}`,
  }),
  [StationMode.Dropoff]: (station, now) => ({
    count: station.docks,
    unit: station.docks === 1 ? 'open dock' : 'open docks',
    detail: `of ${station.capacity} docks · ${reportAge(station, now)}`,
  }),
};

export function stationCardLines(station: Station, mode: StationMode, now: Date): StationCardLines {
  return linesByMode[mode](station, now);
}
