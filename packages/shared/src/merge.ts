import { compareIds } from './compare.js';
import type { GbfsFeed, StationInformation, StationStatus } from './gbfs.js';
import type { CompactStation, Snapshot } from './snapshot.js';

export interface MergeStats {
  infoCount: number;
  statusCount: number;
  matched: number;
  unmatchedInfo: number;
  unmatchedStatus: number;
  invalidInfo: number;
  invalidStatus: number;
}

export interface MergeResult {
  snapshot: Snapshot;
  stats: MergeStats;
}

export function mergeFeeds(
  info: GbfsFeed<StationInformation>,
  status: GbfsFeed<StationStatus>,
  fetchedAt: Date,
): MergeResult {
  const statusById = new Map(status.stations.map((s) => [s.station_id, s]));
  const matchedIds = new Set<string>();
  const stations: CompactStation[] = [];

  for (const i of info.stations) {
    const s = statusById.get(i.station_id);
    if (!s) continue;
    matchedIds.add(i.station_id);
    stations.push({
      id: i.station_id,
      name: i.name,
      lat: i.lat,
      lng: i.lon,
      capacity: i.capacity,
      bikes: s.num_bikes_available,
      ebikes: s.num_ebikes_available,
      docks: s.num_docks_available,
      renting: s.is_renting,
      returning: s.is_returning,
      lastReported: s.last_reported,
    });
  }
  stations.sort((a, b) => compareIds(a.id, b.id));

  return {
    snapshot: {
      schemaVersion: 1,
      fetchedAt,
      feedLastUpdated: status.lastUpdated,
      stationCount: stations.length,
      stations,
    },
    stats: {
      infoCount: info.stations.length,
      statusCount: status.stations.length,
      matched: stations.length,
      unmatchedInfo: info.stations.length - stations.length,
      unmatchedStatus: status.stations.filter((s) => !matchedIds.has(s.station_id)).length,
      invalidInfo: info.invalidCount,
      invalidStatus: status.invalidCount,
    },
  };
}
