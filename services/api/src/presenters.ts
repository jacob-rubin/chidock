import {
  availableCount,
  isSnapshotStale,
  isUsable,
  snapshotAgeSeconds,
  type CompactStation,
  type Snapshot,
  type StationMode,
} from '@chidock/shared';

import type { SnapshotMeta, StationDto } from './schemas.js';

export type StationDtoOptions = { distanceMeters?: number } & (
  { mode?: undefined } | { mode: StationMode; min: number; now: Date }
);

export function toStationDto(station: CompactStation, options: StationDtoOptions = {}): StationDto {
  const { lastReported, ...fields } = station;
  const dto: StationDto = {
    ...fields,
    lastReportedAt: new Date(lastReported * 1000).toISOString(),
  };
  if (options.distanceMeters !== undefined) dto.distanceMeters = Math.round(options.distanceMeters);
  if (options.mode !== undefined) {
    const nowSeconds = Math.floor(options.now.getTime() / 1000);
    dto.meetsThreshold =
      isUsable(station, options.mode, nowSeconds) &&
      availableCount(station, options.mode) >= options.min;
  }
  return dto;
}

export function toSnapshotMeta(snapshot: Snapshot, now: Date): SnapshotMeta {
  return {
    fetchedAt: snapshot.fetchedAt.toISOString(),
    ageSeconds: snapshotAgeSeconds(snapshot, now),
    stale: isSnapshotStale(snapshot, now),
  };
}
