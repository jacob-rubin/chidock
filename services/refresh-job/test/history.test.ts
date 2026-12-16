import type { Table } from '@google-cloud/bigquery';
import { afterEach, describe, expect, it } from 'vitest';

import { appendHistory, openHistoryTable, type HistoryTable } from '../src/history.js';
import type { HistoryRow } from '../src/snapshots.js';
import { captureStdout } from './helpers.js';

const row = (station_id: string): HistoryRow => ({
  station_id,
  fetched_at: new Date('2026-12-10T12:00:00.123Z'),
  bikes: 4,
  ebikes: 1,
  docks: 7,
  is_renting: true,
  is_returning: false,
});

/** A table that records each insert, or rejects every insert with `failure`. */
function fakeTable(failure?: Error) {
  const inserts: object[][] = [];
  const table: HistoryTable = {
    async insert(rows) {
      inserts.push(rows);
      if (failure) throw failure;
    },
  };
  return { table, inserts };
}

let stdout: ReturnType<typeof captureStdout> | undefined;

afterEach(() => {
  stdout?.restore();
  stdout = undefined;
});

describe('appendHistory', () => {
  it('inserts the rows once, with fetched_at as an ISO timestamp', async () => {
    const { table, inserts } = fakeTable();
    await appendHistory([row('station-a'), row('station-b')], table);
    expect(inserts).toEqual([
      [
        { ...row('station-a'), fetched_at: '2026-12-10T12:00:00.123Z' },
        { ...row('station-b'), fetched_at: '2026-12-10T12:00:00.123Z' },
      ],
    ]);
  });

  it('skips the insert when history is off or nothing changed', async () => {
    const { table, inserts } = fakeTable();
    await appendHistory([row('station-a')], undefined);
    await appendHistory([], table);
    expect(inserts).toEqual([]);
  });

  it('logs a warning without station data and resolves when the insert fails', async () => {
    const { table, inserts } = fakeTable(new Error('Permission denied'));
    stdout = captureStdout();
    await expect(appendHistory([row('station-a'), row('station-b')], table)).resolves.toBe(
      undefined,
    );
    expect(inserts).toHaveLength(1);
    expect(stdout.lines).toEqual([
      {
        severity: 'WARNING',
        message: 'Permission denied',
        event: 'history_write_failed',
        changedCount: 2,
      },
    ]);
    expect(JSON.stringify(stdout.lines)).not.toContain('station-a');
  });
});

describe('openHistoryTable', () => {
  it('returns nothing when HISTORY_TABLE is unset', () => {
    expect(openHistoryTable(undefined)).toBeUndefined();
  });

  it('opens the dataset and table named by HISTORY_TABLE', () => {
    const table = openHistoryTable('chidock.history') as Table;
    expect(table.id).toBe('history');
    expect(table.dataset.id).toBe('chidock');
  });
});
