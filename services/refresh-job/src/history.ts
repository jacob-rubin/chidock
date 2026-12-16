import { BigQuery } from '@google-cloud/bigquery';
import { Severity, log } from '@chidock/shared/log';

import type { HistoryRow } from './snapshots.js';

/** The one BigQuery table method the refresh uses, so tests can pass a fake. */
export interface HistoryTable {
  insert(rows: object[]): Promise<unknown>;
}

/** Returns the table named by HISTORY_TABLE ("dataset.table"), or undefined when it is unset. */
export function openHistoryTable(ref: string | undefined): HistoryTable | undefined {
  if (!ref) return undefined;
  const dot = ref.indexOf('.');
  return new BigQuery().dataset(ref.slice(0, dot)).table(ref.slice(dot + 1));
}

/** Inserts changed stations once; history is for analysis, so a failure is logged and never thrown. */
export async function appendHistory(
  rows: HistoryRow[],
  table: HistoryTable | undefined,
): Promise<void> {
  if (!table || rows.length === 0) return;
  try {
    await table.insert(rows.map((row) => ({ ...row, fetched_at: row.fetched_at.toISOString() })));
  } catch (error) {
    log(Severity.Warning, error instanceof Error ? error.message : String(error), {
      event: 'history_write_failed',
      changedCount: rows.length,
    });
  }
}
