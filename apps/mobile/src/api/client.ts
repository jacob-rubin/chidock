import type { LatLng } from '@chidock/shared/mobile';
import createClient from 'openapi-fetch';
import { AppCheckTokenError, RequestTimeoutError, toApiFailure } from './errors';
import type { paths } from './schema';
import { recordSnapshot } from './snapshotStatus';
import type { Place, SnapshotMeta, Station, StationMode, Trip } from './types';

const DEFAULT_TIMEOUT_MS = 10_000;
const APP_CHECK_HEADER = 'X-Firebase-AppCheck';

export interface ApiClientDeps {
  baseUrl: string;
  getAppCheckToken: () => Promise<string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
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
}

interface SendInit {
  signal: AbortSignal;
  headers: Record<string, string>;
}

interface RawResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

function coordinate(value: number): number {
  return Number(value.toFixed(6));
}

function latLngParam({ lat, lng }: LatLng): string {
  return `${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function createApiClient({
  baseUrl,
  getAppCheckToken,
  fetch: fetchImpl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = () => new Date(),
}: ApiClientDeps): ApiClient {
  const http = createClient<paths>({
    baseUrl,
    fetch: (request) => (fetchImpl ?? globalThis.fetch)(request),
  });

  async function send<T>(call: (init: SendInit) => Promise<RawResult<T>>): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const untilDeadline = new Promise<never>((_resolve, reject) => {
      const fail = () => reject(new RequestTimeoutError());
      if (controller.signal.aborted) {
        fail();
        return;
      }
      controller.signal.addEventListener('abort', fail, { once: true });
    });
    // The loser of Promise.race can still reject; a handler keeps that from being unhandled.
    void untilDeadline.catch(() => undefined);

    let token: string;
    try {
      token = await Promise.race([getAppCheckToken(), untilDeadline]);
    } catch (thrown) {
      clearTimeout(timer);
      const timeout = timedOut || thrown instanceof RequestTimeoutError;
      throw toApiFailure({
        thrown: timeout ? new RequestTimeoutError() : new AppCheckTokenError(),
      });
    }

    const request = call({ signal: controller.signal, headers: { [APP_CHECK_HEADER]: token } });
    void request.catch(() => undefined);

    let result: RawResult<T>;
    try {
      result = await Promise.race([request, untilDeadline]);
    } catch (thrown) {
      throw toApiFailure({ thrown: timedOut ? new RequestTimeoutError() : thrown });
    } finally {
      clearTimeout(timer);
    }

    if (result.response.status !== 200 || result.data === undefined) {
      throw toApiFailure({ status: result.response.status, body: result.error });
    }
    return result.data;
  }

  function withSnapshot<T extends { snapshot: SnapshotMeta }>(data: T): T {
    recordSnapshot(data.snapshot, now());
    return data;
  }

  return {
    async trip({ from, to, minBikes, minDocks }) {
      const data = await send((init) =>
        http.GET('/v1/trip', {
          ...init,
          params: { query: { from: latLngParam(from), to: latLngParam(to), minBikes, minDocks } },
        }),
      );
      // openapi-fetch's Readable<T> widens the [lat, lng] polyline tuples to number[][].
      return withSnapshot(data) as Trip;
    },

    async nearbyStations({ at, mode, min, limit }) {
      const data = await send((init) =>
        http.GET('/v1/stations/nearby', {
          ...init,
          params: { query: { lat: coordinate(at.lat), lng: coordinate(at.lng), mode, min, limit } },
        }),
      );
      return withSnapshot(data);
    },

    async station(id, { mode, min }) {
      const data = await send((init) =>
        http.GET('/v1/stations/{id}', {
          ...init,
          params: { path: { id }, query: { mode, min } },
        }),
      );
      return withSnapshot(data);
    },

    async searchPlaces({ query, near }) {
      const data = await send((init) =>
        http.GET('/v1/places/search', {
          ...init,
          params: { query: { q: query, near: latLngParam(near) } },
        }),
      );
      return data.places;
    },
  };
}
