import { performance } from 'node:perf_hooks';

import { mergeFeeds, type MergeStats } from '@chidock/shared';

import type { JobConfig } from './config.js';
import { RefreshError, RefreshReason } from './errors.js';
import { fetchFeeds, type FetchImpl } from './fetchFeeds.js';
import { type WriteOutcome, type SnapshotWriter } from './writers/types.js';

/** A run fails when fewer than this share of station_information stations have a status. */
export const MIN_MATCHED_RATIO = 0.5;

export interface RefreshResult {
  stationCount: number;
  fetchedAt: Date;
  stats: MergeStats;
  durationMs: number;
  outcome: WriteOutcome;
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

  if (snapshot.stations.length === 0) {
    throw new RefreshError(RefreshReason.EmptySnapshot, 'merged snapshot has no stations');
  }
  const informationRows = stats.infoCount + stats.invalidInfo;
  if (snapshot.stations.length < MIN_MATCHED_RATIO * informationRows) {
    throw new RefreshError(
      RefreshReason.TooFewMatched,
      `only ${snapshot.stations.length} of ${informationRows} stations have a status`,
    );
  }

  let outcome: WriteOutcome;
  try {
    outcome = await writer.write(snapshot);
  } catch (error) {
    throw new RefreshError(RefreshReason.WriteFailed, 'snapshot write failed', {
      cause: error,
    });
  }

  return {
    stationCount: snapshot.stations.length,
    fetchedAt,
    stats,
    durationMs: Math.round(performance.now() - started),
    outcome,
  };
}
