import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Firestore } from '@google-cloud/firestore';

import { SnapshotWriterKind, loadConfig, type JobConfig } from './config.js';
import { RefreshError } from './errors.js';
import type { FetchImpl } from './fetchFeeds.js';
import { Severity, createLogger, type LineSink } from './log.js';
import { runRefresh } from './run.js';
import { FileSnapshotWriter } from './writers/file.js';
import { FirestoreSnapshotWriter } from './writers/firestore.js';
import type { SnapshotWriter } from './writers/types.js';

export interface MainDeps {
  env?: NodeJS.ProcessEnv;
  stdout?: LineSink;
  fetchImpl?: FetchImpl;
  now?: () => Date;
  createWriter?: (config: JobConfig) => SnapshotWriter;
}

export function createWriter(config: JobConfig): SnapshotWriter {
  if (config.snapshotWriter === SnapshotWriterKind.File) {
    return new FileSnapshotWriter(config.snapshotFile);
  }
  return new FirestoreSnapshotWriter(new Firestore({ projectId: config.gcpProjectId }));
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
    writer = makeWriter(config);
    const result = await runRefresh({ config, writer, fetchImpl, now });
    log(Severity.Info, 'snapshot written', {
      event: 'snapshot_written',
      stationCount: result.stationCount,
      bytes: result.bytes,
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
