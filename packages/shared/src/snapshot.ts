import os from 'node:os';
import path from 'node:path';

import { z } from 'zod';

/** A snapshot older than this many seconds is stale (the refresh job is likely failing). */
export const STALE_SNAPSHOT_SECONDS = 600;

const nonNegativeInt = z.int().nonnegative();

const CompactStationSchema = z.object({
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
  /** Unix seconds of the station's last report. */
  lastReported: nonNegativeInt,
});

/** One station in a snapshot: `station_information` joined with `station_status`. */
export type CompactStation = z.output<typeof CompactStationSchema>;

const snapshotShape = {
  schemaVersion: z.literal(1),
  /** ISO 8601 UTC, e.g. `2026-10-12T08:14:00.123Z`. */
  fetchedAt: z.iso.datetime(),
  /** Unix seconds from `station_status.last_updated`. */
  feedLastUpdated: nonNegativeInt,
  stationCount: nonNegativeInt,
  stations: z.array(CompactStationSchema),
};

const stationCountMatches = (s: { stationCount: number; stations: unknown[] }): boolean =>
  s.stationCount === s.stations.length;
const stationCountMessage = {
  message: 'stationCount must equal stations.length',
  path: ['stationCount'],
};

/** The JSON form of a snapshot (local files and serialized documents). */
export const SnapshotJsonSchema = z
  .object(snapshotShape)
  .refine(stationCountMatches, stationCountMessage);

export type SnapshotJson = z.output<typeof SnapshotJsonSchema>;

/** Readers may pass `fetchedAt` as a Date (Firestore Timestamps converted) or as an ISO string. */
const SnapshotInputSchema = z
  .object({
    ...snapshotShape,
    fetchedAt: z
      .union([z.date(), z.iso.datetime()])
      .transform((v) => (v instanceof Date ? v : new Date(v))),
  })
  .refine(stationCountMatches, stationCountMessage);

export interface Snapshot {
  schemaVersion: 1;
  /** When the refresh job fetched the feeds. */
  fetchedAt: Date;
  /** Unix seconds from `station_status.last_updated`. */
  feedLastUpdated: number;
  stationCount: number;
  stations: CompactStation[];
}

/** Compact JSON with `fetchedAt` as an ISO 8601 UTC string. */
export function serializeSnapshot(s: Snapshot): string {
  const json: SnapshotJson = {
    schemaVersion: s.schemaVersion,
    fetchedAt: s.fetchedAt.toISOString(),
    feedLastUpdated: s.feedLastUpdated,
    stationCount: s.stationCount,
    stations: s.stations,
  };
  return JSON.stringify(json);
}

/**
 * Validates a snapshot given as JSON text or an already-parsed object. Throws a SyntaxError for
 * invalid JSON text and a ZodError for an invalid snapshot.
 */
export function parseSnapshot(input: string | unknown): Snapshot {
  const value: unknown = typeof input === 'string' ? JSON.parse(input) : input;
  return SnapshotInputSchema.parse(value);
}

/** Whole seconds since the snapshot was fetched, floored and never below 0. */
export function snapshotAgeSeconds(s: Snapshot, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - s.fetchedAt.getTime()) / 1000));
}

/** True when the snapshot is more than STALE_SNAPSHOT_SECONDS old. */
export function isSnapshotStale(s: Snapshot, now: Date): boolean {
  return snapshotAgeSeconds(s, now) > STALE_SNAPSHOT_SECONDS;
}

/** History document ID: the fetch time as ISO 8601 with seconds precision, e.g. `2026-10-12T08:14:00Z`. */
export function snapshotDocumentId(fetchedAt: Date): string {
  return fetchedAt.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Default local snapshot file shared by the job's `file` writer and the API's `file` store. */
export function defaultSnapshotFilePath(): string {
  return path.join(os.tmpdir(), 'chidock-snapshot.json');
}
