import { BigQuery } from '@google-cloud/bigquery';
import { Severity, log } from '@chidock/shared/log';

import type { HistoryRow } from './snapshots.js';

export async function appendHistory(
  rows: HistoryRow[],
  historyTable: string | undefined,
): Promise<void> {
  if (!historyTable || rows.length === 0) return;
  const [dataset = '', table = ''] = historyTable.split('.');
  try {
    await new BigQuery()
      .dataset(dataset)
      .table(table)
      .insert(rows.map((row) => ({ ...row, fetched_at: row.fetched_at.toISOString() })));
  } catch (error) {
    log(Severity.Warning, error instanceof Error ? error.message : String(error), {
      event: 'history_write_failed',
      changedCount: rows.length,
    });
  }
}
