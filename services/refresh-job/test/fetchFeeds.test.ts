import { GbfsParseError } from '@chidock/shared';
import { sampleStationInformationFeed, sampleStationStatusFeed } from '@chidock/shared/testing';
import { describe, expect, it } from 'vitest';

import { RefreshError } from '../src/errors.js';
import { FeedConfigKey, fetchFeeds } from '../src/fetchFeeds.js';
import {
  INFO_URL,
  STATUS_URL,
  TEST_CONFIG,
  captureRejection,
  fakeFetch,
  type FeedReply,
} from './helpers.js';

async function expectRefreshError(replies: {
  info?: FeedReply;
  status?: FeedReply;
}): Promise<RefreshError> {
  const error = await captureRejection(fetchFeeds(TEST_CONFIG, fakeFetch(replies).fetchImpl));
  expect(error).toBeInstanceOf(RefreshError);
  return error as RefreshError;
}

const http = (status: number) => ({
  response: () => new Response('<html>oops</html>', { status }),
});

describe('fetchFeeds', () => {
  it('reads only the feed URLs and the timeout from the job config', () => {
    expect(FeedConfigKey).toEqual({
      StationInformationUrl: 'stationInformationUrl',
      StationStatusUrl: 'stationStatusUrl',
      FetchTimeoutMs: 'fetchTimeoutMs',
    });
  });

  it('returns both parsed feeds', async () => {
    const { info, status } = await fetchFeeds(TEST_CONFIG, fakeFetch().fetchImpl);
    expect(info.stations).toHaveLength(sampleStationInformationFeed.data.stations.length);
    expect(info.lastUpdated).toBe(sampleStationInformationFeed.last_updated);
    expect(status.stations).toHaveLength(sampleStationStatusFeed.data.stations.length - 1);
    expect(status.invalidCount).toBe(1);
  });

  it('requests both URLs with a timeout signal and the expected headers', async () => {
    const fake = fakeFetch();
    await fetchFeeds(TEST_CONFIG, fake.fetchImpl);
    expect(fake.calls.map((c) => c.url).sort()).toEqual([INFO_URL, STATUS_URL]);
    for (const { init } of fake.calls) {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      const headers = new Headers(init?.headers);
      expect(headers.get('accept')).toBe('application/json');
      expect(headers.get('user-agent')).toBe('chidock-refresh-job');
    }
  });

  it('requests both feeds in parallel', async () => {
    const started: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetchImpl = async (input: string | URL | Request) => {
      const url = String(input);
      started.push(url);
      if (started.length === 2) release();
      await gate;
      return Response.json(
        url === INFO_URL ? sampleStationInformationFeed : sampleStationStatusFeed,
      );
    };
    await fetchFeeds(TEST_CONFIG, fetchImpl as typeof fetch);
    expect(started).toHaveLength(2);
  });

  it('times out after fetchTimeoutMs', async () => {
    const fetchImpl = (_input: unknown, init?: RequestInit) => {
      const signal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal?.reason));
      });
    };
    const error = await captureRejection(
      fetchFeeds({ ...TEST_CONFIG, fetchTimeoutMs: 20 }, fetchImpl as typeof fetch),
    );
    expect(error).toBeInstanceOf(RefreshError);
    expect((error as RefreshError).reason).toBe('NETWORK');
    expect((error as RefreshError).message).toMatch(/timed out/);
  });

  it.each([
    ['info', 'station_information'],
    ['status', 'station_status'],
  ] as const)('maps HTTP 500 on %s to HTTP_STATUS', async (which, feed) => {
    const error = await expectRefreshError({ [which]: http(500) });
    expect(error.reason).toBe('HTTP_STATUS');
    expect(error.httpStatus).toBe(500);
    expect(error.feed).toBe(feed);
    expect(error.message).toBe(`${feed} returned HTTP 500`);
  });

  it('maps a 404 to HTTP_STATUS and never puts the body in the message', async () => {
    const error = await expectRefreshError({ status: http(404) });
    expect(error.reason).toBe('HTTP_STATUS');
    expect(error.message).not.toContain('oops');
  });

  it('maps a rejected fetch to NETWORK', async () => {
    const error = await expectRefreshError({ info: { reject: new TypeError('fetch failed') } });
    expect(error.reason).toBe('NETWORK');
    expect(error.feed).toBe('station_information');
    expect(error.message).toBe('station_information request failed');
  });

  it('maps an aborted fetch (timeout) to NETWORK', async () => {
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const error = await expectRefreshError({ status: { reject: timeout } });
    expect(error.reason).toBe('NETWORK');
    expect(error.feed).toBe('station_status');
    expect(error.message).toBe('station_status request timed out');
  });

  it('maps a body that fails mid-read to NETWORK', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.error(new TypeError('terminated'));
      },
    });
    const error = await expectRefreshError({ info: { response: () => new Response(body) } });
    expect(error.reason).toBe('NETWORK');
  });

  it('maps a non-JSON body to INVALID_JSON', async () => {
    const error = await expectRefreshError({
      status: { response: () => new Response('<html>not json</html>') },
    });
    expect(error.reason).toBe('INVALID_JSON');
    expect(error.feed).toBe('station_status');
    expect(error.message).toBe('station_status returned invalid JSON');
  });

  it('maps { "data": {} } to INVALID_SHAPE', async () => {
    const error = await expectRefreshError({ info: { json: { data: {} } } });
    expect(error.reason).toBe('INVALID_SHAPE');
    expect(error.feed).toBe('station_information');
    expect(error.cause).toBeInstanceOf(GbfsParseError);
  });

  it('maps a non-2.3 feed to INVALID_SHAPE', async () => {
    const status = { ...structuredClone(sampleStationStatusFeed), version: '1.1' };
    const error = await expectRefreshError({ status: { json: status } });
    expect(error.reason).toBe('INVALID_SHAPE');
    expect(error.message).toContain('unsupported GBFS version 1.1');
  });
});
