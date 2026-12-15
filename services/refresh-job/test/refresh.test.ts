import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { refreshOnce } from '../src/refresh.js';
import { TEST_ENV, captureStdout, stubEnv, stubFetch, type FeedReply } from './helpers.js';

/** Sample feeds with only the first `count` matching station_status stations kept. */
function statusKeeping(count: number): FeedReply {
  const feed = structuredClone(sampleStationStatusFeed);
  const infoIds = new Set(sampleStationInformationFeed.data.stations.map((s) => s.station_id));
  feed.data.stations = feed.data.stations.filter((s) => infoIds.has(s.station_id)).slice(0, count);
  return { json: feed };
}

let stdout: ReturnType<typeof captureStdout> | undefined;

afterEach(() => {
  stdout?.restore();
  stdout = undefined;
});

async function refreshWith(
  replies: { info?: FeedReply; status?: FeedReply } = {},
  env: Record<string, string> = TEST_ENV,
) {
  stubEnv(env);
  stubFetch(replies);
  stdout = captureStdout();
  const ok = await refreshOnce();
  return { ok, lines: stdout.lines };
}

describe('refreshOnce', () => {
  it('logs one refresh_failed line when the database settings are missing', async () => {
    const { ok, lines } = await refreshWith(
      {},
      { GBFS_STATION_INFORMATION_URL: TEST_ENV.GBFS_STATION_INFORMATION_URL },
    );
    expect(ok).toBe(false);
    expect(lines).toEqual([
      {
        severity: 'ERROR',
        message: expect.stringContaining('DATABASE_URL'),
        event: 'refresh_failed',
      },
    ]);
  });

  it('names the failing feed and fails before writing', async () => {
    const { ok, lines } = await refreshWith({
      status: { response: () => new Response('', { status: 503 }) },
    });
    expect(ok).toBe(false);
    expect(lines).toEqual([
      { severity: 'ERROR', message: 'station_status returned HTTP 503', event: 'refresh_failed' },
    ]);
  });

  it('fails before writing when no station merged', async () => {
    const { ok, lines } = await refreshWith({ status: statusKeeping(0) });
    expect(ok).toBe(false);
    expect(lines).toEqual([
      { severity: 'ERROR', message: 'merged snapshot has no stations', event: 'refresh_failed' },
    ]);
  });

  it('fails before writing when fewer than half the stations have a status', async () => {
    const { ok, lines } = await refreshWith({ status: statusKeeping(3) });
    expect(ok).toBe(false);
    expect(lines).toEqual([
      { severity: 'ERROR', message: 'only 3 of 7 stations have a status', event: 'refresh_failed' },
    ]);
  });

  it('logs refresh_failed when the database cannot be reached', async () => {
    const { ok, lines } = await refreshWith();
    expect(ok).toBe(false);
    expect(lines).toEqual([
      {
        severity: 'ERROR',
        message: expect.stringContaining('ECONNREFUSED'),
        event: 'refresh_failed',
      },
    ]);
  });
});
