import { performance } from 'node:perf_hooks';

import { mergeFeeds, type MergeStats, type Snapshot } from '@chidock/shared';
import { createPool } from '@chidock/shared/db';
import { Severity, log } from '@chidock/shared/log';

import { loadConfig } from './config.js';
import { fetchFeeds } from './feeds.js';
import { appendHistory, openHistoryTable } from './history.js';
import { writeSnapshot } from './snapshots.js';

/** A run fails when fewer than this share of station_information stations have a status. */
export const MIN_MATCHED_RATIO = 0.5;

/** Throws unless enough stations merged; a bad run must fail before writing so the previous snapshot stays. */
function checkStationCount(snapshot: Snapshot, stats: MergeStats): void {
  const stationCount = snapshot.stations.length;
  if (stationCount === 0) throw new Error('merged snapshot has no stations');
  if (stationCount < MIN_MATCHED_RATIO * stats.infoCount) {
    throw new Error(`only ${stationCount} of ${stats.infoCount} stations have a status`);
  }
}

/** Runs one refresh and logs snapshot_written; throws if any step fails. */
export async function refresh(): Promise<void> {
  const started = performance.now();
  const config = loadConfig();
  const { info, status } = await fetchFeeds(config);
  const { snapshot, stats } = mergeFeeds(info, status, new Date());
  checkStationCount(snapshot, stats);

  const database = await createPool(config.database, { max: 1 });
  try {
    const changed = await writeSnapshot(database.pool, snapshot);
    await appendHistory(changed, openHistoryTable(config.historyTable));
    log(Severity.Info, 'snapshot written', {
      event: 'snapshot_written',
      stationCount: snapshot.stations.length,
      changedCount: changed.length,
      durationMs: Math.round(performance.now() - started),
    });
  } finally {
    await database.close().catch(() => undefined);
  }
}
