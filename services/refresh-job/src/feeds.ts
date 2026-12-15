import {
  parseStationInformation,
  parseStationStatus,
  type GbfsFeed,
  type StationInformation,
  type StationStatus,
} from '@chidock/shared';

import type { RefreshConfig } from './config.js';

export type FetchImpl = typeof globalThis.fetch;

enum Feed {
  StationInformation = 'station_information',
  StationStatus = 'station_status',
}

/** Fetches and parses both feeds in parallel; errors name the feed and never include its body. */
export async function fetchFeeds(
  config: RefreshConfig,
  fetchImpl: FetchImpl = globalThis.fetch,
): Promise<{ info: GbfsFeed<StationInformation>; status: GbfsFeed<StationStatus> }> {
  const requestFailed = (feed: Feed, error: unknown) => {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return new Error(`${feed} request ${timedOut ? 'timed out' : 'failed'}`, { cause: error });
  };

  const fetchFeed = async <T>(
    feed: Feed,
    url: string,
    parse: (json: unknown) => GbfsFeed<T>,
  ): Promise<GbfsFeed<T>> => {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        signal: AbortSignal.timeout(config.fetchTimeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'chidock-refresh' },
      });
    } catch (error) {
      throw requestFailed(feed, error);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`${feed} returned HTTP ${response.status}`);
    }
    let body: string;
    try {
      body = await response.text();
    } catch (error) {
      throw requestFailed(feed, error);
    }
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch (error) {
      throw new Error(`${feed} returned invalid JSON`, { cause: error });
    }
    return parse(json);
  };

  const [info, status] = await Promise.all([
    fetchFeed(Feed.StationInformation, config.stationInformationUrl, parseStationInformation),
    fetchFeed(Feed.StationStatus, config.stationStatusUrl, parseStationStatus),
  ]);
  return { info, status };
}
