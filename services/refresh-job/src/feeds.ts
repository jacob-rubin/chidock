import {
  parseStationInformation,
  parseStationStatus,
  type GbfsFeed,
  type StationInformation,
  type StationStatus,
} from '@chidock/shared';

import type { RefreshConfig } from './config.js';

enum Feed {
  StationInformation = 'station_information',
  StationStatus = 'station_status',
}

/** Fetches and parses both feeds in parallel; any failure throws an error naming the feed. */
export async function fetchFeeds(
  config: RefreshConfig,
): Promise<{ info: GbfsFeed<StationInformation>; status: GbfsFeed<StationStatus> }> {
  const fetchFeed = async <T>(
    feed: Feed,
    url: string,
    parse: (json: unknown) => GbfsFeed<T>,
  ): Promise<GbfsFeed<T>> => {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(config.fetchTimeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'chidock-refresh' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parse(await response.json());
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`could not load ${feed}: ${reason}`, { cause: error });
    }
  };

  const [info, status] = await Promise.all([
    fetchFeed(Feed.StationInformation, config.stationInformationUrl, parseStationInformation),
    fetchFeed(Feed.StationStatus, config.stationStatusUrl, parseStationStatus),
  ]);
  return { info, status };
}
