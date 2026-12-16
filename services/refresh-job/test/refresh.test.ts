import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { refresh } from '../src/refresh.js';
import {
  TEST_ENV,
  captureRejection,
  captureStdout,
  stubEnv,
  stubFetch,
  type FeedReply,
} from './helpers.js';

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

/** Runs refresh() with fake feeds and env, expecting it to throw; returns the message and any log lines. */
async function failingRefresh(
  replies: { info?: FeedReply; status?: FeedReply } = {},
  env: Record<string, string> = TEST_ENV,
) {
  stubEnv(env);
  stubFetch(replies);
  stdout = captureStdout();
  const error = await captureRejection(refresh());
  return { message: error instanceof Error ? error.message : String(error), lines: stdout.lines };
}

describe('refresh', () => {
  it('throws when the database settings are missing', async () => {
    const { message, lines } = await failingRefresh(
      {},
      { GBFS_STATION_INFORMATION_URL: TEST_ENV.GBFS_STATION_INFORMATION_URL },
    );
    expect(message).toContain('DATABASE_URL');
    expect(lines).toEqual([]);
  });

  it('names the failing feed and fails before writing', async () => {
    const { message, lines } = await failingRefresh({
      status: { response: () => new Response('', { status: 503 }) },
    });
    expect(message).toBe('could not load station_status: HTTP 503');
    expect(lines).toEqual([]);
  });

  it('fails before writing when no station merged', async () => {
    const { message, lines } = await failingRefresh({ status: statusKeeping(0) });
    expect(message).toBe('merged snapshot has no stations');
    expect(lines).toEqual([]);
  });

  it('fails before writing when fewer than half the stations have a status', async () => {
    const { message, lines } = await failingRefresh({ status: statusKeeping(3) });
    expect(message).toBe('only 3 of 7 stations have a status');
    expect(lines).toEqual([]);
  });

  it('throws when the database cannot be reached', async () => {
    const { message, lines } = await failingRefresh();
    expect(message).toContain('ECONNREFUSED');
    expect(lines).toEqual([]);
  });
});
