import { BigQuery } from '@google-cloud/bigquery';
import { Severity, log } from '@chidock/shared/log';

import type { HistoryRow } from './snapshots.js';

function splitHistoryTable(historyTable: string) {
  const [datasetId = '', tableId = ''] = historyTable.split('.');
  return { datasetId, tableId };
}

export async function appendHistory(
  rows: HistoryRow[],
  historyTable: string | undefined,
): Promise<void> {
  if (!historyTable || rows.length === 0) return;
  const { datasetId, tableId } = splitHistoryTable(historyTable);
  try {
    await new BigQuery()
      .dataset(datasetId)
      .table(tableId)
      .insert(rows.map((row) => ({ ...row, fetched_at: row.fetched_at.toISOString() })));
  } catch (error) {
    log(Severity.Warning, error instanceof Error ? error.message : String(error), {
      event: 'history_write_failed',
      changedCount: rows.length,
    });
  }
}
