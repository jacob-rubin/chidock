import { performance } from 'node:perf_hooks';

import { mergeFeeds } from '@chidock/shared';
import { createPool } from '@chidock/shared/db';

import { loadConfig } from './config.js';
import { fetchFeeds, type FetchImpl } from './feeds.js';
import { writeSnapshot } from './snapshots.js';

/** A run fails when fewer than this share of station_information stations have a status. */
export const MIN_MATCHED_RATIO = 0.5;

enum Severity {
  Info = 'INFO',
  Error = 'ERROR',
}

/** One JSON line; Cloud Logging reads severity and message from it. */
function log(severity: Severity, message: string, fields: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ severity, message, ...fields })}\n`);
}

export interface RefreshOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: FetchImpl;
}

/** Runs one refresh and logs one line about it; true unless it logged refresh_failed. */
export async function refreshOnce({
  env = process.env,
  fetchImpl = globalThis.fetch,
}: RefreshOptions = {}): Promise<boolean> {
  const started = performance.now();
  try {
    const config = loadConfig(env);
    const { info, status } = await fetchFeeds(config, fetchImpl);
    const { snapshot, stats } = mergeFeeds(info, status, new Date());
    const stationCount = snapshot.stations.length;
    // A bad run fails before writing, so the previous snapshot stays in place.
    if (stationCount === 0) throw new Error('merged snapshot has no stations');
    if (stationCount < MIN_MATCHED_RATIO * stats.infoCount) {
      throw new Error(`only ${stationCount} of ${stats.infoCount} stations have a status`);
    }

    const database = await createPool(config.database, { max: 1 });
    let changed;
    try {
      changed = await writeSnapshot(database.pool, snapshot);
    } finally {
      await database.close().catch(() => undefined);
    }

    log(Severity.Info, 'snapshot written', {
      event: 'snapshot_written',
      stationCount,
      changedCount: changed.length,
      durationMs: Math.round(performance.now() - started),
    });
    return true;
  } catch (error) {
    log(Severity.Error, error instanceof Error ? error.message : String(error), {
      event: 'refresh_failed',
    });
    return false;
  }
}
