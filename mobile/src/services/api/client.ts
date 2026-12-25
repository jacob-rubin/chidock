import type { LatLng } from '@chidock/shared/mobile';
import createClient from 'openapi-fetch';
import { getAppConfig } from '@/config/runtimeConfig';
import { getAppCheckToken } from '@/services/app-check/appCheck';
import { roundLatLng } from '@/utils/geo/roundLatLng';
import { AppCheckTokenError, RequestTimeoutError, toApiFailure } from './errors';
import type { paths } from './schema';
import type { LegKind, Place, SnapshotMeta, Station, StationMode, Trip, TripLeg } from './types';

const REQUEST_TIMEOUT_MS = 10_000;
const APP_CHECK_HEADER = 'X-Firebase-AppCheck';
const COORD_DECIMALS = 6;

export interface ApiClientDeps {
  baseUrl: string;
  getAppCheckToken: () => Promise<string>;
}

export interface ApiClient {
  trip(q: { from: LatLng; to: LatLng; minBikes: number; minDocks: number }): Promise<Trip>;
  nearbyStations(q: {
    at: LatLng;
    mode: StationMode;
    min: number;
    limit: number;
  }): Promise<{ stations: Station[]; snapshot: SnapshotMeta }>;
  station(
    id: string,
    q: { mode: StationMode; min: number },
  ): Promise<{ station: Station; snapshot: SnapshotMeta }>;
  searchPlaces(q: { query: string; near: LatLng }): Promise<Place[]>;
  /** Current details for up to 5 Place IDs. IDs that no longer have a place are left out. */
  lookupPlaces(ids: readonly string[]): Promise<Place[]>;
  directions(q: { from: LatLng; to: LatLng; mode: LegKind }): Promise<TripLeg>;
}

interface RequestOptions {
  signal: AbortSignal;
  headers: Record<string, string>;
}

function latLngParam({ lat, lng }: LatLng): string {
  return `${lat.toFixed(COORD_DECIMALS)},${lng.toFixed(COORD_DECIMALS)}`;
}

export function createApiClient({ baseUrl, getAppCheckToken }: ApiClientDeps): ApiClient {
  const http = createClient<paths>({ baseUrl });

  async function send<T>(
    call: (options: RequestOptions) => Promise<{ data?: T; error?: unknown; response: Response }>,
  ): Promise<T> {
    const token = await getAppCheckToken().catch(() => {
      throw toApiFailure({ thrown: new AppCheckTokenError() });
    });

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const { data, error, response } = await call({
        signal: controller.signal,
        headers: { [APP_CHECK_HEADER]: token },
      });
      if (!response.ok || data === undefined) {
        throw toApiFailure({ status: response.status, body: error });
      }
      return data;
    } catch (thrown) {
      throw toApiFailure({ thrown: timedOut ? new RequestTimeoutError() : thrown });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async trip({ from, to, minBikes, minDocks }) {
      const data = await send((options) =>
        http.GET('/v1/trip', {
          ...options,
          params: { query: { from: latLngParam(from), to: latLngParam(to), minBikes, minDocks } },
        }),
      );
      // openapi-fetch's Readable<T> widens the [lat, lng] polyline tuples to number[][].
      return data as Trip;
    },

    nearbyStations: ({ at, mode, min, limit }) =>
      send((options) =>
        http.GET('/v1/stations/nearby', {
          ...options,
          params: { query: { ...roundLatLng(at, COORD_DECIMALS), mode, min, limit } },
        }),
      ),

    station: (id, { mode, min }) =>
      send((options) =>
        http.GET('/v1/stations/{id}', {
          ...options,
          params: { path: { id }, query: { mode, min } },
        }),
      ),

    async searchPlaces({ query, near }) {
      const data = await send((options) =>
        http.GET('/v1/places/search', {
          ...options,
          params: { query: { q: query, near: latLngParam(near) } },
        }),
      );
      return data.places;
    },

    async lookupPlaces(ids) {
      const data = await send((options) =>
        http.GET('/v1/places', { ...options, params: { query: { ids: ids.join(',') } } }),
      );
      return data.places;
    },

    async directions({ from, to, mode }) {
      const data = await send((options) =>
        http.GET('/v1/directions', {
          ...options,
          params: { query: { from: latLngParam(from), to: latLngParam(to), mode } },
        }),
      );
      // openapi-fetch's Readable<T> widens the [lat, lng] polyline tuples to number[][].
      return data.leg as TripLeg;
    },
  };
}

let defaultClient: ApiClient | null = null;

function getClient(): ApiClient {
  defaultClient ??= createApiClient({
    baseUrl: getAppConfig().apiBaseUrl,
    getAppCheckToken,
  });
  return defaultClient;
}

export const api: ApiClient = {
  trip: (q) => getClient().trip(q),
  nearbyStations: (q) => getClient().nearbyStations(q),
  station: (id, q) => getClient().station(id, q),
  searchPlaces: (q) => getClient().searchPlaces(q),
  lookupPlaces: (ids) => getClient().lookupPlaces(ids),
  directions: (q) => getClient().directions(q),
};
