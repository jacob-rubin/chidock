import * as runtimeConfig from '@/config/runtimeConfig';
import { AppEnv } from '@/config/runtimeConfig';
import * as appCheck from '@/services/app-check/appCheck';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { api as defaultApi, createApiClient } from '@/services/api/client';
import { LegKind, StationMode, type SnapshotMeta, type Station } from '@/services/api/types';

const BASE_URL = 'https://api.example.test';
const FROM = { lat: 41.87812345, lng: -87.62981234 };
const TO = { lat: 41.89211119, lng: -87.61201111 };

const snapshot: SnapshotMeta = { fetchedAt: '2026-11-27T11:59:20Z', ageSeconds: 40, stale: false };
const station: Station = {
  id: 'abc 1',
  name: 'State St & Randolph St',
  lat: 41.8847,
  lng: -87.6278,
  capacity: 20,
  bikes: 7,
  ebikes: 2,
  docks: 12,
  renting: true,
  returning: true,
  lastReportedAt: '2026-11-27T11:58:00Z',
  distanceMeters: 210,
  meetsThreshold: true,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setup(respond: (request: Request) => Promise<Response> | Response) {
  const requests: Request[] = [];
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const request = input as Request;
    requests.push(request);
    return respond(request);
  });
  const getAppCheckToken = jest.fn(async () => 'app-check-token');
  const api = createApiClient({
    baseUrl: BASE_URL,
    getAppCheckToken,
  });
  return { api, requests, fetch, getAppCheckToken };
}

function only(requests: Request[]): { request: Request; url: URL } {
  expect(requests).toHaveLength(1);
  const request = requests[0] as Request;
  return { request, url: new URL(request.url) };
}

async function failureOf(promise: Promise<unknown>): Promise<ApiFailure> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiFailure);
    return error as ApiFailure;
  }
  throw new Error('expected the request to fail');
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('requests', () => {
  test('trip sends rounded coordinates, thresholds, and the App Check token', async () => {
    const trip = {
      outcome: 'ok',
      pickup: station,
      dropoff: station,
      legs: [],
      totals: { distanceMeters: 2400, durationSeconds: 840 },
      warnings: [],
      snapshot,
    };
    const { api, requests } = setup(() => json(trip));

    await expect(api.trip({ from: FROM, to: TO, minBikes: 2, minDocks: 3 })).resolves.toEqual(trip);

    const { request, url } = only(requests);
    expect(request.method).toBe('GET');
    expect(request.headers.get('X-Firebase-AppCheck')).toBe('app-check-token');
    expect(url.origin + url.pathname).toBe(`${BASE_URL}/v1/trip`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: '41.878123,-87.629812',
      to: '41.892111,-87.612011',
      minBikes: '2',
      minDocks: '3',
    });
  });

  test('nearbyStations sends the point, mode, threshold, and limit', async () => {
    const body = { stations: [station], snapshot };
    const { api, requests } = setup(() => json(body));

    await expect(
      api.nearbyStations({ at: FROM, mode: StationMode.Dropoff, min: 1, limit: 3 }),
    ).resolves.toEqual(body);

    const { url } = only(requests);
    expect(url.pathname).toBe('/v1/stations/nearby');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: '41.878123',
      lng: '-87.629812',
      mode: 'dropoff',
      min: '1',
      limit: '3',
    });
  });

  test('station encodes the id and sends mode and threshold', async () => {
    const body = { station, snapshot };
    const { api, requests } = setup(() => json(body));

    await expect(api.station('abc 1', { mode: StationMode.Pickup, min: 4 })).resolves.toEqual(body);

    const { url } = only(requests);
    expect(url.pathname).toBe('/v1/stations/abc%201');
    expect(Object.fromEntries(url.searchParams)).toEqual({ mode: 'pickup', min: '4' });
  });

  test('directions sends both ends and the mode and returns the leg', async () => {
    const leg = {
      kind: 'ride',
      from: { lat: 41.878123, lng: -87.629812 },
      to: { lat: 41.892111, lng: -87.612011 },
      distanceMeters: 2400,
      durationSeconds: 540,
      polyline: [
        [41.878123, -87.629812],
        [41.892111, -87.612011],
      ],
      steps: [{ instruction: 'Head north on Wells St', distanceMeters: 2400, pathIndex: 0 }],
    };
    const { api, requests } = setup(() => json({ leg }));

    await expect(api.directions({ from: FROM, to: TO, mode: LegKind.Ride })).resolves.toEqual(leg);

    const { url } = only(requests);
    expect(url.pathname).toBe('/v1/directions');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: '41.878123,-87.629812',
      to: '41.892111,-87.612011',
      mode: 'ride',
    });
  });

  test('searchPlaces sends the query and bias point and returns the places', async () => {
    const places = [
      { name: 'Union Station', address: '225 S Canal St', lat: 41.8787, lng: -87.64 },
    ];
    const { api, requests } = setup(() => json({ places }));

    await expect(api.searchPlaces({ query: 'Union Station', near: TO })).resolves.toEqual(places);

    const { url } = only(requests);
    expect(url.pathname).toBe('/v1/places/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'Union Station',
      near: '41.892111,-87.612011',
    });
  });

  test('lookupPlaces asks for every ID in one request', async () => {
    const places = [{ id: 'I-A', name: 'A', address: null, lat: 41.8787, lng: -87.64 }];
    const { api, requests } = setup(() => json({ places }));

    await expect(api.lookupPlaces(['I-A', 'I-B'])).resolves.toEqual(places);

    const { url } = only(requests);
    expect(url.pathname).toBe('/v1/places');
    expect(Object.fromEntries(url.searchParams)).toEqual({ ids: 'I-A,I-B' });
  });
});

describe('failures', () => {
  test('a token failure becomes an App Check failure before any request', async () => {
    const { api, fetch, getAppCheckToken } = setup(() => json({}));
    getAppCheckToken.mockRejectedValueOnce(new Error('attestation failed'));

    const failure = await failureOf(api.searchPlaces({ query: 'Union', near: TO }));

    expect(failure.kind).toBe(ApiFailureKind.AppCheck);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('an error response is mapped by status and code', async () => {
    const { api } = setup(() =>
      json({ error: { code: 'NO_USABLE_STATION', message: 'No station' } }, 503),
    );

    const failure = await failureOf(api.trip({ from: FROM, to: TO, minBikes: 2, minDocks: 2 }));

    expect(failure.kind).toBe(ApiFailureKind.NoUsableStation);
    expect(failure.status).toBe(503);
  });

  test('a network error is offline', async () => {
    const { api } = setup(() => {
      throw new TypeError('Network request failed');
    });

    const failure = await failureOf(api.searchPlaces({ query: 'Union', near: TO }));

    expect(failure.kind).toBe(ApiFailureKind.Offline);
  });

  test('failures never carry the base URL or the request coordinates', async () => {
    const { api } = setup((request) => {
      throw new TypeError(`Failed to fetch ${request.url}`);
    });
    const offline = await failureOf(api.trip({ from: FROM, to: TO, minBikes: 2, minDocks: 2 }));

    const { api: rejecting } = setup((request) =>
      json({ error: { code: 'VALIDATION_ERROR', message: `bad ${request.url}` } }, 400),
    );
    const invalid = await failureOf(
      rejecting.trip({ from: FROM, to: TO, minBikes: 2, minDocks: 2 }),
    );

    for (const failure of [offline, invalid]) {
      const printed = [failure.message, failure.stack ?? '', JSON.stringify(failure)].join('\n');
      expect(printed).not.toContain('example.test');
      expect(printed).not.toMatch(/41\.87|87\.62|41\.89|87\.61/);
    }
  });

  describe('timeout', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('aborts after 10 seconds', async () => {
      const { api } = setup(
        (request) =>
          new Promise<Response>((_resolve, reject) => {
            request.signal.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted.', 'AbortError')),
            );
          }),
      );
      let settled = false;
      const pending = failureOf(api.searchPlaces({ query: 'Union', near: TO })).finally(() => {
        settled = true;
      });

      await jest.advanceTimersByTimeAsync(9_999);
      expect(settled).toBe(false);

      await jest.advanceTimersByTimeAsync(1);
      const failure = await pending;
      expect(failure.kind).toBe(ApiFailureKind.Timeout);
    });

    test('clears the timer when the response arrives', async () => {
      const { api } = setup(() => json({ places: [] }));

      await api.searchPlaces({ query: 'Union', near: TO });

      expect(jest.getTimerCount()).toBe(0);
    });
  });
});

test('default api client wires runtime config and App Check on first request', async () => {
  jest.spyOn(runtimeConfig, 'getAppConfig').mockReturnValue({
    appEnv: AppEnv.Development,
    apiBaseUrl: BASE_URL,
    appCheckDebugToken: null,
  });
  jest.spyOn(appCheck, 'getAppCheckToken').mockResolvedValue('default-token');
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(json({ stations: [], snapshot }));

  const response = await defaultApi.nearbyStations({
    at: FROM,
    mode: StationMode.Pickup,
    min: 1,
    limit: 1,
  });

  expect(response).toEqual({ stations: [], snapshot });
  const request = fetchSpy.mock.calls[0]?.[0] as Request;
  expect(request.url).toContain(`${BASE_URL}/v1/stations/nearby`);
  expect(request.headers.get('X-Firebase-AppCheck')).toBe('default-token');
});
