import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { appendHistory } from '../src/history.js';
import type { HistoryRow } from '../src/snapshots.js';
import { captureStdout, type FakeBigQuery } from './helpers.js';

const bigquery = vi.hoisted((): FakeBigQuery => ({ inserts: [] }));

vi.mock('@google-cloud/bigquery', async () =>
  (await import('./helpers.js')).fakeBigQueryModule(bigquery),
);

const row = (station_id: string): HistoryRow => ({
  station_id,
  name: `Station ${station_id}`,
  fetched_at: new Date('2026-12-10T12:00:00.123Z'),
  bikes: 4,
  ebikes: 1,
  docks: 7,
  is_renting: true,
  is_returning: false,
});

let stdout: ReturnType<typeof captureStdout> | undefined;

beforeEach(() => {
  bigquery.inserts = [];
  bigquery.failure = undefined;
});

afterEach(() => {
  stdout?.restore();
  stdout = undefined;
});

describe('appendHistory', () => {
  it('inserts the rows once into the named table, with fetched_at as an ISO timestamp', async () => {
    await appendHistory([row('station-a'), row('station-b')], 'chidock.history');
    expect(bigquery.inserts).toEqual([
      {
        dataset: 'chidock',
        table: 'history',
        rows: [
          { ...row('station-a'), fetched_at: '2026-12-10T12:00:00.123Z' },
          { ...row('station-b'), fetched_at: '2026-12-10T12:00:00.123Z' },
        ],
      },
    ]);
  });

  it('skips the insert when HISTORY_TABLE is unset or nothing changed', async () => {
    await appendHistory([row('station-a')], undefined);
    await appendHistory([], 'chidock.history');
    expect(bigquery.inserts).toEqual([]);
  });

  it('logs a warning without station data and resolves when the insert fails', async () => {
    bigquery.failure = new Error('Permission denied');
    stdout = captureStdout();
    await expect(
      appendHistory([row('station-a'), row('station-b')], 'chidock.history'),
    ).resolves.toBe(undefined);
    expect(bigquery.inserts).toHaveLength(1);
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
