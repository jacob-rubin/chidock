import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { fetchFeeds } from '../src/feeds.js';
import {
  INFO_URL,
  STATUS_URL,
  TEST_CONFIG,
  captureRejection,
  stubFetch,
  type FeedReply,
} from './helpers.js';

async function failureMessage(replies: { info?: FeedReply; status?: FeedReply }) {
  stubFetch(replies);
  const error = await captureRejection(fetchFeeds(TEST_CONFIG));
  expect(error).toBeInstanceOf(Error);
  return (error as Error).message;
}

const http = (status: number) => ({
  response: () => new Response('<html>oops</html>', { status }),
});

describe('fetchFeeds', () => {
  it('returns both parsed feeds', async () => {
    stubFetch();
    const { info, status } = await fetchFeeds(TEST_CONFIG);
    expect(info.stations).toHaveLength(sampleStationInformationFeed.data.stations.length);
    expect(info.lastUpdated).toBe(sampleStationInformationFeed.last_updated);
    expect(status.stations).toHaveLength(sampleStationStatusFeed.data.stations.length - 1);
    expect(status.invalidCount).toBe(1);
  });

  it('requests both URLs with a timeout signal and the expected headers', async () => {
    const calls = stubFetch();
    await fetchFeeds(TEST_CONFIG);
    expect(calls.map((c) => c.url).sort()).toEqual([INFO_URL, STATUS_URL]);
    for (const { init } of calls) {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      const headers = new Headers(init?.headers);
      expect(headers.get('accept')).toBe('application/json');
      expect(headers.get('user-agent')).toBe('chidock-refresh');
    }
  });

  it('requests both feeds in parallel', async () => {
    const started: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = String(input);
      started.push(url);
      if (started.length === 2) release();
      await gate;
      return Response.json(
        url === INFO_URL ? sampleStationInformationFeed : sampleStationStatusFeed,
      );
    });
    await fetchFeeds(TEST_CONFIG);
    expect(started).toHaveLength(2);
  });

  it('times out after fetchTimeoutMs', async () => {
    vi.stubGlobal('fetch', (_input: unknown, init?: RequestInit) => {
      const signal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal?.reason));
      });
    });
    const error = await captureRejection(fetchFeeds({ ...TEST_CONFIG, fetchTimeoutMs: 20 }));
    expect((error as Error).message).toBe(
      'could not load station_information: The operation was aborted due to timeout',
    );
  });

  it.each([
    ['info', 'station_information'],
    ['status', 'station_status'],
  ] as const)('names %s when it answers HTTP 500', async (which, feed) => {
    expect(await failureMessage({ [which]: http(500) })).toBe(`could not load ${feed}: HTTP 500`);
  });

  it('never puts an HTTP error body in the message', async () => {
    expect(await failureMessage({ status: http(404) })).not.toContain('oops');
  });

  it('reports a rejected fetch', async () => {
    expect(await failureMessage({ info: { reject: new TypeError('fetch failed') } })).toBe(
      'could not load station_information: fetch failed',
    );
  });

  it('reports a body that fails mid-read', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.error(new TypeError('terminated'));
      },
    });
    expect(await failureMessage({ info: { response: () => new Response(body) } })).toBe(
      'could not load station_information: terminated',
    );
  });

  it('reports a non-JSON body', async () => {
    expect(
      await failureMessage({ status: { response: () => new Response('<html>not json</html>') } }),
    ).toMatch(/^could not load station_status: .*not valid JSON$/);
  });

  it('names the feed when its shape is invalid', async () => {
    expect(await failureMessage({ info: { json: { data: {} } } })).toMatch(
      /^could not load station_information: station_information feed has an invalid/,
    );
  });

  it('rejects a non-2.3 feed', async () => {
    const status = { ...structuredClone(sampleStationStatusFeed), version: '1.1' };
    expect(await failureMessage({ status: { json: status } })).toMatch(
      /^could not load station_status: station_status feed has unsupported GBFS version 1\.1/,
    );
  });
});
