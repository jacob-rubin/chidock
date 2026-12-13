import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPool } from '@chidock/shared/db';

import { loadConfig, type JobConfig } from './config.js';
import { RefreshError } from './errors.js';
import type { FetchImpl } from './fetchFeeds.js';
import { Severity, createLogger, type LineSink } from './log.js';
import { runRefresh } from './run.js';
import { PostgresSnapshotWriter } from './writers/postgres.js';
import { WriteOutcome, type SnapshotWriter } from './writers/types.js';

export interface MainDeps {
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

/** Returns the process exit code: 0 on success, 1 on any failure. */
export async function main({
  env = process.env,
  stdout = process.stdout,
  fetchImpl = globalThis.fetch,
  now,
  createWriter: makeWriter = createWriter,
}: MainDeps = {}): Promise<number> {
  const log = createLogger(stdout);
  let writer: SnapshotWriter | undefined;
  let code: number;

  try {
    const config = loadConfig(env);
    writer = await makeWriter(config);
    const result = await runRefresh({ config, writer, fetchImpl, now });
    const committed = result.outcome === WriteOutcome.Written;
    log(Severity.Info, committed ? 'snapshot written' : 'snapshot skipped', {
      event: committed ? 'snapshot_written' : 'snapshot_skipped',
      stationCount: result.stationCount,
      fetchedAt: result.fetchedAt.toISOString(),
      durationMs: result.durationMs,
      stats: result.stats,
    });
    code = 0;
  } catch (error) {
    log(Severity.Error, messageOf(error), {
      event: 'refresh_failed',
      reason: error instanceof RefreshError ? error.reason : 'UNEXPECTED',
    });
    code = 1;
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
  return code;
}

/** True when `argv1` (the script Node was started with) is the module at `moduleUrl`. */
export function isEntryPoint(moduleUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(path.resolve(argv1)) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

if (isEntryPoint(import.meta.url, process.argv[1])) {
  process.exitCode = await main();
}
