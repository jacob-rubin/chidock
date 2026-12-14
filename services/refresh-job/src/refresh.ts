import { createPool } from '@chidock/shared/db';

import { loadConfig, type JobConfig } from './config.js';
import { RefreshError } from './errors.js';
import type { FetchImpl } from './fetchFeeds.js';
import { Severity, createLogger, type LineSink } from './log.js';
import { runRefresh } from './run.js';
import { PostgresSnapshotWriter } from './writers/postgres.js';
import type { SnapshotWriter } from './writers/types.js';

export interface RefreshDeps {
  env?: NodeJS.ProcessEnv;
  stdout?: LineSink;
  fetchImpl?: FetchImpl;
  now?: () => Date;
  createWriter?: (config: JobConfig) => SnapshotWriter | Promise<SnapshotWriter>;
}

export async function createWriter(config: JobConfig): Promise<SnapshotWriter> {
  return new PostgresSnapshotWriter(await createPool(config.database, { max: 1 }));
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Runs one refresh, logs one result line, always closes the writer; true unless refresh_failed. */
export async function refreshOnce({
  env = process.env,
  stdout = process.stdout,
  fetchImpl = globalThis.fetch,
  now,
  createWriter: makeWriter = createWriter,
}: RefreshDeps = {}): Promise<boolean> {
  const log = createLogger(stdout);
  let writer: SnapshotWriter | undefined;
  let ok: boolean;

  try {
    const config = loadConfig(env);
    writer = await makeWriter(config);
    const result = await runRefresh({ config, writer, fetchImpl, now });
    log(Severity.Info, 'snapshot written', {
      event: 'snapshot_written',
      stationCount: result.stationCount,
      fetchedAt: result.fetchedAt.toISOString(),
      durationMs: result.durationMs,
      stats: result.stats,
    });
    ok = true;
  } catch (error) {
    log(Severity.Error, messageOf(error), {
      event: 'refresh_failed',
      reason: error instanceof RefreshError ? error.reason : 'UNEXPECTED',
    });
    ok = false;
  }

  if (writer) {
    try {
      await writer.close();
    } catch (error) {
      log(Severity.Warning, `writer close failed: ${messageOf(error)}`, {
        event: 'writer_close_failed',
      });
    }
  }
  return ok;
}
