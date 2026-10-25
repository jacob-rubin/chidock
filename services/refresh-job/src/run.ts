import { performance } from 'node:perf_hooks';

import { mergeFeeds, serializeSnapshot, type MergeStats } from '@chidock/shared';

import type { JobConfig } from './config.js';
import { RefreshError, RefreshReason } from './errors.js';
import { fetchFeeds, type FetchImpl } from './fetchFeeds.js';
import type { SnapshotWriter } from './writers/types.js';

/** Firestore's document limit is 1 MiB; fail well before it. */
export const MAX_SNAPSHOT_BYTES = 900 * 1024;
/** A run fails when fewer than this share of station_information stations have a status. */
export const MIN_MATCHED_RATIO = 0.5;

export interface RefreshResult {
  stationCount: number;
  bytes: number;
  fetchedAt: Date;
  stats: MergeStats;
  durationMs: number;
}

export interface RunRefreshOptions {
  config: JobConfig;
  writer: SnapshotWriter;
  fetchImpl?: FetchImpl;
  now?: () => Date;
}

/** Nothing is written unless every check passes, so a bad run leaves the previous snapshot. */
export async function runRefresh({
  config,
  writer,
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
}: RunRefreshOptions): Promise<RefreshResult> {
  const started = performance.now();

  const { info, status } = await fetchFeeds(config, fetchImpl);
  const fetchedAt = now();
  const { snapshot, stats } = mergeFeeds(info, status, fetchedAt);

  if (snapshot.stationCount === 0) {
    throw new RefreshError(RefreshReason.EmptySnapshot, 'merged snapshot has no stations');
  }
  if (snapshot.stationCount < MIN_MATCHED_RATIO * stats.infoCount) {
    throw new RefreshError(
      RefreshReason.TooFewMatched,
      `only ${snapshot.stationCount} of ${stats.infoCount} stations have a status`,
    );
  }

  const bytes = Buffer.byteLength(serializeSnapshot(snapshot));
  if (bytes > MAX_SNAPSHOT_BYTES) {
    throw new RefreshError(
      RefreshReason.SnapshotTooLarge,
      `snapshot is ${bytes} bytes; limit is ${MAX_SNAPSHOT_BYTES}`,
    );
  }

  try {
    await writer.write(snapshot);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new RefreshError(RefreshReason.WriteFailed, `snapshot write failed: ${detail}`, {
      cause: error,
    });
  }

  return {
    stationCount: snapshot.stationCount,
    bytes,
    fetchedAt,
    stats,
    durationMs: Math.round(performance.now() - started),
  };
}
