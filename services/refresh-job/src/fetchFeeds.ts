import {
  GbfsParseError,
  parseStationInformation,
  parseStationStatus,
  type GbfsFeed,
  type StationInformation,
  type StationStatus,
} from '@chidock/shared';

import type { JobConfig } from './config.js';
import { FeedName, RefreshError, RefreshReason } from './errors.js';

export type FetchImpl = typeof globalThis.fetch;

export enum FeedConfigKey {
  StationInformationUrl = 'stationInformationUrl',
  StationStatusUrl = 'stationStatusUrl',
  FetchTimeoutMs = 'fetchTimeoutMs',
}

export type FeedConfig = Pick<JobConfig, FeedConfigKey>;

export interface FetchedFeeds {
  info: GbfsFeed<StationInformation>;
  status: GbfsFeed<StationStatus>;
}

export async function fetchFeeds(
  config: FeedConfig,
  fetchImpl: FetchImpl = globalThis.fetch,
): Promise<FetchedFeeds> {
  const [info, status] = await Promise.all([
    fetchFeed(FeedName.StationInformation, config.stationInformationUrl, parseStationInformation),
    fetchFeed(FeedName.StationStatus, config.stationStatusUrl, parseStationStatus),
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
        throw new RefreshError(
          RefreshReason.HttpStatus,
          `${feed} returned HTTP ${response.status}`,
          { feed, httpStatus: response.status },
        );
      }
      body = await response.text();
    } catch (error) {
      if (error instanceof RefreshError) throw error;
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new RefreshError(
        RefreshReason.Network,
        `${feed} request ${timedOut ? 'timed out' : 'failed'}`,
        { feed, cause: error },
      );
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch (error) {
      throw new RefreshError(RefreshReason.InvalidJson, `${feed} returned invalid JSON`, {
        feed,
        cause: error,
      });
    }

    try {
      return parse(json);
    } catch (error) {
      if (error instanceof GbfsParseError) {
        throw new RefreshError(RefreshReason.InvalidShape, error.message, { feed, cause: error });
      }
      throw error;
    }
  }
}
