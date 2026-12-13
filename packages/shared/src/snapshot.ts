import { z } from 'zod';

import { STALE_SNAPSHOT_SECONDS } from './stale.js';

export { STALE_SNAPSHOT_SECONDS };

const nonNegativeInt = z.int().nonnegative();

export const CompactStationSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  capacity: nonNegativeInt,
  bikes: nonNegativeInt,
  ebikes: nonNegativeInt,
  docks: nonNegativeInt,
  renting: z.boolean(),
  returning: z.boolean(),
  lastReported: nonNegativeInt,
});

export type CompactStation = z.output<typeof CompactStationSchema>;

export interface Snapshot {
  fetchedAt: Date;
  stations: CompactStation[];
}

export function snapshotAgeSeconds(fetchedAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - fetchedAt.getTime()) / 1000));
}

export function isSnapshotStale(fetchedAt: Date, now: Date): boolean {
  return snapshotAgeSeconds(fetchedAt, now) > STALE_SNAPSHOT_SECONDS;
}
