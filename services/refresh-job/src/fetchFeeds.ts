import {
  GbfsParseError,
  parseStationInformation,
  parseStationStatus,
  type GbfsFeed,
  type StationInformation,
  type StationStatus,
} from '@chidock/shared';

import type { JobConfig } from './config.js';
import { RefreshError, type FeedName } from './errors.js';

export type FetchImpl = typeof globalThis.fetch;

export type FeedConfig = Pick<
  JobConfig,
  'stationInformationUrl' | 'stationStatusUrl' | 'fetchTimeoutMs'
>;

export interface FetchedFeeds {
  info: GbfsFeed<StationInformation>;
  status: GbfsFeed<StationStatus>;
}

export async function fetchFeeds(
  config: FeedConfig,
  fetchImpl: FetchImpl = globalThis.fetch,
): Promise<FetchedFeeds> {
  const [info, status] = await Promise.all([
    fetchFeed('station_information', config.stationInformationUrl, parseStationInformation),
    fetchFeed('station_status', config.stationStatusUrl, parseStationStatus),
  ]);
  return { info, status };

  async function fetchFeed<T>(
    feed: FeedName,
    url: string,
    parse: (json: unknown) => GbfsFeed<T>,
  ): Promise<GbfsFeed<T>> {
    let body: string;
    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(config.fetchTimeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'chidock-refresh-job' },
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new RefreshError('HTTP_STATUS', `${feed} returned HTTP ${response.status}`, {
          feed,
          httpStatus: response.status,
        });
      }
      body = await response.text();
    } catch (error) {
      if (error instanceof RefreshError) throw error;
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new RefreshError('NETWORK', `${feed} request ${timedOut ? 'timed out' : 'failed'}`, {
        feed,
        cause: error,
      });
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch (error) {
      throw new RefreshError('INVALID_JSON', `${feed} returned invalid JSON`, {
        feed,
        cause: error,
      });
    }

    try {
      return parse(json);
    } catch (error) {
      if (error instanceof GbfsParseError) {
        throw new RefreshError('INVALID_SHAPE', error.message, { feed, cause: error });
      }
      throw error;
    }
  }
}
