import { LOOP } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { AppleMapsProvider } from '../../src/maps/apple/client.js';
import { createSecretTextLoader } from '../../src/maps/apple/secret.js';
import { AppleTokenManager } from '../../src/maps/apple/token.js';
import { MapsFailureReason, MapsUpstreamError, TransportType } from '../../src/maps/types.js';
import { captureLogger } from '../helpers.js';
import { jsonResponse, testKeys } from './appleKeys.js';

const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

type FetchArgs = [input: string | URL | Request, init?: RequestInit];

function setup(...responses: Array<Response | Error>) {
  const queue = [...responses];
  const fetchMock = vi.fn((..._args: FetchArgs) => {
    const next = queue.shift();
    if (next === undefined) throw new Error('unexpected fetch');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  vi.stubGlobal('fetch', fetchMock);
  let issued = 0;
  const tokens = {
    getAccessToken: vi.fn(() => Promise.resolve(`access-${issued}`)),
    invalidate: vi.fn(() => {
      issued += 1;
    }),
  };
  const { log, logs } = captureLogger();
  const maps = new AppleMapsProvider({
    tokens,
    log,
  });
  return { maps, fetchMock, tokens, logs };
}

function requestOf(fetchMock: ReturnType<typeof setup>['fetchMock'], call = 0) {
  const [input, init] = fetchMock.mock.calls[call] ?? [];
  const url = new URL(String(input));
  return {
    url,
    params: Object.fromEntries(url.searchParams),
    authorization: new Headers(init?.headers).get('authorization'),
    signal: init?.signal,
  };
}

const searchResult = (name: string, lines?: string[]) => ({
  name,
  coordinate: { latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng },
  ...(lines ? { formattedAddressLines: lines } : {}),
  poiCategory: 'Marina',
  country: 'United States',
});

/** Shaped like Apple's DirectionsResponse: routes index steps, steps index stepPaths. */
const DIRECTIONS_BODY = {
  origin: {},
  destination: {},
  routes: [
    {
      name: 'Lake Shore Trail',
      distanceMeters: 3120,
      durationSeconds: 744,
      transportType: 'Cycling',
      stepIndexes: [0, 1, 2],
      hasTolls: false,
    },
  ],
  steps: [
    { stepPathIndex: 0, distanceMeters: 0, durationSeconds: 0 },
    {
      stepPathIndex: 1,
      distanceMeters: 1200,
      durationSeconds: 300,
      instructions: 'Turn left onto E Randolph St',
    },
    {
      stepPathIndex: 2,
      distanceMeters: 1920,
      durationSeconds: 444,
      instructions: 'Turn right onto Lakefront Trail',
    },
    { stepPathIndex: 3, distanceMeters: 99, durationSeconds: 9, instructions: 'Unused route' },
  ],
  stepPaths: [
    [{ latitude: 41.8781, longitude: -87.6298 }],
    [
      { latitude: 41.8781, longitude: -87.6298 },
      { latitude: 41.8846, longitude: -87.6247 },
    ],
    [
      { latitude: 41.8846, longitude: -87.6247 },
      { latitude: 41.8917, longitude: -87.6086 },
    ],
    [{ latitude: 1, longitude: 1 }],
  ],
};

function expectScrubbed(error: unknown): void {
  expect(error).toBeInstanceOf(MapsUpstreamError);
  const message = (error as Error).message;
  expect(message).not.toMatch(/maps-api\.apple\.com|q=|https?:/);
  expect(message).not.toMatch(/41|87|navy/i);
}

describe('AppleMapsProvider.search', () => {
  it('calls /v1/search biased to the point and limited to the US', async () => {
    const { maps, fetchMock } = setup(jsonResponse({ results: [] }));
    await maps.search('navy pier', LOOP);
    const request = requestOf(fetchMock);
    expect(request.url.origin + request.url.pathname).toBe('https://maps-api.apple.com/v1/search');
    expect(request.url.search).toContain('searchRegion=42.08,-87.52,41.64,-87.94');
    expect(request.url.search).toContain(`searchLocation=${LOOP.lat},${LOOP.lng}`);
    expect(request.url.search).not.toContain('%2C');
    expect(request.params).toEqual({
      q: 'navy pier',
      searchLocation: `${LOOP.lat},${LOOP.lng}`,
      searchRegion: '42.08,-87.52,41.64,-87.94',
      searchRegionPriority: 'required',
      limitToCountries: 'US',
      lang: 'en-US',
    });
    expect(request.authorization).toBe('Bearer access-0');
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it('maps results to places, joining address lines, and caps local matches at 5', async () => {
    const results = [
      ...Array.from({ length: 8 }, () => ({
        name: 'Outside',
        coordinate: { latitude: 55.68, longitude: 12.57 },
      })),
      searchResult('Navy Pier', ['600 E Grand Ave', 'Chicago, IL 60611', 'United States']),
      searchResult('Navy Pier Park'),
      searchResult('Navy Pier Ferris Wheel', []),
      ...Array.from({ length: 7 }, (_, i) => searchResult(`Extra ${i}`)),
    ];
    const { maps } = setup(jsonResponse({ results, displayMapRegion: {} }));
    const places = await maps.search('navy', LOOP);
    expect(places).toHaveLength(5);
    expect(places.slice(0, 3)).toEqual([
      {
        name: 'Navy Pier',
        address: '600 E Grand Ave, Chicago, IL 60611, United States',
        ...NAVY_PIER,
      },
      { name: 'Navy Pier Park', address: null, ...NAVY_PIER },
      { name: 'Navy Pier Ferris Wheel', address: null, ...NAVY_PIER },
    ]);
  });

  it('treats a response without results as no places', async () => {
    const { maps } = setup(jsonResponse({}));
    expect(await maps.search('navy', LOOP)).toEqual([]);
  });

  it('retries without searchRegionPriority when Apple rejects the required region', async () => {
    const { maps, fetchMock } = setup(
      jsonResponse({ message: 'Bad Request' }, 400),
      jsonResponse({ results: [searchResult('Navy Pier')] }),
    );
    const places = await maps.search('navy', LOOP);
    expect(places).toEqual([{ name: 'Navy Pier', address: null, ...NAVY_PIER }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestOf(fetchMock, 1).params).toEqual({
      q: 'navy',
      searchLocation: `${LOOP.lat},${LOOP.lng}`,
      searchRegion: '42.08,-87.52,41.64,-87.94',
      limitToCountries: 'US',
      lang: 'en-US',
    });
  });

  it('retries without searchRegion when Apple still rejects the region hint', async () => {
    const { maps, fetchMock } = setup(
      jsonResponse({ message: 'Bad Request' }, 400),
      jsonResponse({ message: 'Bad Request' }, 400),
      jsonResponse({
        results: [
          {
            name: 'Outside',
            coordinate: { latitude: 55.68, longitude: 12.57 },
          },
          searchResult('Navy Pier'),
        ],
      }),
    );
    const places = await maps.search('navy', LOOP);
    expect(places).toEqual([{ name: 'Navy Pier', address: null, ...NAVY_PIER }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(requestOf(fetchMock, 2).params).toEqual({
      q: 'navy',
      searchLocation: `${LOOP.lat},${LOOP.lng}`,
      limitToCountries: 'US',
      lang: 'en-US',
    });
  });

  it('does not retry a search 500', async () => {
    const { maps, fetchMock } = setup(jsonResponse({ error: 'boom' }, 500));
    const error = await maps.search('navy', LOOP).catch((e: unknown) => e);
    expectScrubbed(error);
    expect((error as Error).message).toBe('Apple Maps search request failed (status 500)');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('AppleMapsProvider.directions', () => {
  it('calls /v1/directions with the transport type', async () => {
    const { maps, fetchMock } = setup(jsonResponse(DIRECTIONS_BODY));
    await maps.directions(LOOP, NAVY_PIER, TransportType.Cycling);
    const request = requestOf(fetchMock);
    expect(request.url.pathname).toBe('/v1/directions');
    expect(request.params).toEqual({
      origin: `${LOOP.lat},${LOOP.lng}`,
      destination: `${NAVY_PIER.lat},${NAVY_PIER.lng}`,
      transportType: 'Cycling',
      lang: 'en-US',
    });
  });

  it("maps the first route's distance, duration, steps, and de-duplicated polyline", async () => {
    const { maps } = setup(jsonResponse(DIRECTIONS_BODY));
    expect(await maps.directions(LOOP, NAVY_PIER, TransportType.Cycling)).toEqual({
      distanceMeters: 3120,
      durationSeconds: 744,
      steps: [
        { instruction: '', distanceMeters: 0, pathIndex: 0 },
        { instruction: 'Turn left onto E Randolph St', distanceMeters: 1200, pathIndex: 0 },
        { instruction: 'Turn right onto Lakefront Trail', distanceMeters: 1920, pathIndex: 1 },
      ],
      polyline: [
        [41.8781, -87.6298],
        [41.8846, -87.6247],
        [41.8917, -87.6086],
      ],
    });
  });

  it('starts each step after the previous path when paths do not share an endpoint', async () => {
    const body = {
      routes: [{ distanceMeters: 300, durationSeconds: 60, stepIndexes: [0, 1, 2] }],
      steps: [
        { stepPathIndex: 0, distanceMeters: 100, instructions: 'Head north' },
        { stepPathIndex: 1, distanceMeters: 0, instructions: 'Continue' },
        { stepPathIndex: 2, distanceMeters: 200, instructions: 'Turn right' },
      ],
      stepPaths: [
        [
          { latitude: 41.8781, longitude: -87.6298 },
          { latitude: 41.879, longitude: -87.6298 },
        ],
        [],
        [
          { latitude: 41.8791, longitude: -87.6297 },
          { latitude: 41.8791, longitude: -87.628 },
        ],
      ],
    };
    const { maps } = setup(jsonResponse(body));
    const result = await maps.directions(LOOP, NAVY_PIER, TransportType.Walking);
    expect(result.polyline).toHaveLength(4);
    expect(result.steps.map((step) => step.pathIndex)).toEqual([0, 1, 2]);
  });

  it('gives a step with an empty path index 0 when the polyline is still empty', async () => {
    const body = {
      routes: [{ distanceMeters: 100, durationSeconds: 60, stepIndexes: [0, 1] }],
      steps: [
        { stepPathIndex: 0, distanceMeters: 0 },
        { stepPathIndex: 1, distanceMeters: 100, instructions: 'Head north' },
      ],
      stepPaths: [
        [],
        [
          { latitude: 41.8781, longitude: -87.6298 },
          { latitude: 41.879, longitude: -87.6298 },
        ],
      ],
    };
    const { maps } = setup(jsonResponse(body));
    const result = await maps.directions(LOOP, NAVY_PIER, TransportType.Walking);
    expect(result.steps.map((step) => step.pathIndex)).toEqual([0, 0]);
  });

  it('throws "No route found" when there are no routes', async () => {
    const { maps } = setup(jsonResponse({ ...DIRECTIONS_BODY, routes: [] }));
    await expect(maps.directions(LOOP, NAVY_PIER, TransportType.Walking)).rejects.toThrow(
      new MapsUpstreamError('No route found', MapsFailureReason.Malformed, 200),
    );
  });
});

describe('AppleMapsProvider errors', () => {
  it('refreshes the token once and retries after a 401', async () => {
    const { maps, fetchMock, tokens } = setup(
      jsonResponse({ error: { message: 'Not Authorized' } }, 401),
      jsonResponse(DIRECTIONS_BODY),
    );
    const result = await maps.directions(LOOP, NAVY_PIER, TransportType.Walking);
    expect(result.distanceMeters).toBe(3120);
    expect(tokens.invalidate).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestOf(fetchMock, 1).authorization).toBe('Bearer access-1');
  });

  it('gives up after a second 401', async () => {
    const { maps, fetchMock, tokens } = setup(jsonResponse({}, 401), jsonResponse({}, 401));
    const error = await maps.search('navy', LOOP).catch((e: unknown) => e);
    expectScrubbed(error);
    expect((error as Error).message).toBe('Apple Maps search request failed (status 401)');
    expect(tokens.invalidate).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws a scrubbed MapsUpstreamError on a 500', async () => {
    const { maps } = setup(jsonResponse({ error: 'boom' }, 500));
    const error = await maps
      .directions(LOOP, NAVY_PIER, TransportType.Walking)
      .catch((e: unknown) => e);
    expectScrubbed(error);
    expect((error as Error).message).toBe('Apple Maps directions request failed (status 500)');
  });

  it('throws a scrubbed MapsUpstreamError on a network error', async () => {
    const { maps } = setup(
      new TypeError('fetch failed: https://maps-api.apple.com/v1/search?q=navy'),
    );
    expectScrubbed(await maps.search('navy', LOOP).catch((e: unknown) => e));
  });

  it('times out slow requests', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: string | URL | Request, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
          }),
      ),
    );
    const tokens = { getAccessToken: () => Promise.resolve('t'), invalidate: () => {} };
    const maps = new AppleMapsProvider({
      tokens,
      log: captureLogger().log,
      timeoutMs: 20,
    });
    const error = await maps.search('navy', LOOP).catch((e: unknown) => e);
    expectScrubbed(error);
    expect((error as Error).message).toBe('Apple Maps search request failed');
  });

  it('throws a scrubbed MapsUpstreamError on a malformed body', async () => {
    const { maps } = setup(jsonResponse({ results: [{ name: 'Navy Pier' }] }));
    expectScrubbed(await maps.search('navy', LOOP).catch((e: unknown) => e));
  });

  it('logs each call as a maps_request event without the query or coordinates', async () => {
    const { maps, logs } = setup(jsonResponse({ results: [] }), jsonResponse({}, 500));
    await maps.search('navy', LOOP);
    await maps.directions(LOOP, NAVY_PIER, TransportType.Walking).catch(() => undefined);
    expect(logs.entries().filter((e) => e.event === 'maps_request')).toEqual([
      expect.objectContaining({ provider: 'apple', operation: 'search', outcome: 'ok' }),
      expect.objectContaining({
        provider: 'apple',
        operation: 'directions',
        outcome: 'error',
        reason: 'status',
        status: 500,
      }),
    ]);
    expect(logs.text).not.toMatch(/navy|41\.8|87\.6|maps-api/i);
  });

  it('logs each Apple search attempt without the query or coordinates', async () => {
    const { maps, logs } = setup(
      jsonResponse({ message: 'Bad Request' }, 400),
      jsonResponse({
        results: [
          {
            name: 'Outside',
            coordinate: { latitude: 55.68, longitude: 12.57 },
          },
          searchResult('Navy Pier'),
        ],
      }),
    );
    await maps.search('navy', LOOP);
    expect(logs.entries().filter((e) => e.event === 'maps_request')).toEqual([
      expect.objectContaining({
        provider: 'apple',
        operation: 'search',
        outcome: 'error',
        reason: 'status',
        status: 400,
        searchMode: 'required-region',
      }),
      expect.objectContaining({
        provider: 'apple',
        operation: 'search',
        outcome: 'ok',
        searchMode: 'region',
        appleResultCount: 2,
        placeCount: 1,
      }),
    ]);
    expect(logs.text).not.toMatch(/navy|41\.8|87\.6|maps-api/i);
  });

  it('logs a malformed Apple search body without the query or coordinates', async () => {
    const { maps, logs } = setup(jsonResponse({ results: [{ name: 'Navy Pier' }] }));
    await maps.search('navy', LOOP).catch(() => undefined);
    expect(logs.entries().filter((e) => e.event === 'maps_request')).toEqual([
      expect.objectContaining({
        provider: 'apple',
        operation: 'search',
        outcome: 'error',
        reason: 'malformed',
        status: 200,
      }),
    ]);
    expect(logs.text).not.toMatch(/navy|41\.8|87\.6|maps-api/i);
  });

  it('logs Apple search diagnostics without the query, coordinates, or URL', async () => {
    const { maps, logs } = setup(
      jsonResponse(
        {
          message: 'Bad Request for navy at 42.08,-87.52',
          details: [
            'Invalid searchRegion 42.08,-87.52,41.64,-87.94',
            'See https://maps-api.apple.com/v1/search?q=navy',
          ],
        },
        400,
      ),
      jsonResponse({
        results: [
          {
            name: 'Outside',
            coordinate: { latitude: 55.68, longitude: 12.57 },
            countryCode: 'DK',
          },
          { ...searchResult('Navy Pier'), countryCode: 'US' },
        ],
        displayMapRegion: {},
      }),
    );
    await maps.search('navy', LOOP);
    expect(logs.entries().filter((e) => e.event === 'maps_request')).toEqual([
      expect.objectContaining({
        provider: 'apple',
        operation: 'search',
        outcome: 'error',
        reason: 'status',
        status: 400,
        searchMode: 'required-region',
        paramNames: [
          'lang',
          'limitToCountries',
          'q',
          'searchLocation',
          'searchRegion',
          'searchRegionPriority',
        ],
        hasSearchRegion: true,
        hasSearchLocation: true,
        hasSearchRegionPriority: true,
        searchRegionPartCount: 4,
        searchLocationPartCount: 2,
        queryHasEncodedComma: false,
        queryHasLiteralComma: true,
        searchTextLength: 4,
        searchLocationInChicago: true,
        limitToCountries: 'US',
        lang: 'en-US',
        searchRegionPriority: 'required',
        contentType: 'application/json',
        appleMessage: 'Bad Request for [redacted] at [redacted]',
        appleDetails: ['Invalid searchRegion [redacted]', 'See [redacted]'],
      }),
      expect.objectContaining({
        provider: 'apple',
        operation: 'search',
        outcome: 'ok',
        searchMode: 'region',
        appleResultCount: 2,
        placeCount: 1,
        outsideChicagoCount: 1,
        countryCodes: ['DK', 'US'],
        responseKeys: ['displayMapRegion', 'results'],
        paramNames: ['lang', 'limitToCountries', 'q', 'searchLocation', 'searchRegion'],
        hasSearchRegion: true,
        hasSearchRegionPriority: false,
        queryHasEncodedComma: false,
        queryHasLiteralComma: true,
      }),
    ]);
    expect(logs.text).not.toMatch(/navy|41\.8|42\.08|87\.6|87\.52|maps-api/i);
  });
});

describe('Apple provider with the real token manager', () => {
  it('loads the private key secret once across many requests', async () => {
    const { privatePem } = await testKeys();
    const accessSecretVersion = vi.fn(() =>
      Promise.resolve([{ payload: { data: Buffer.from(privatePem) } }] as [
        { payload: { data: Buffer } },
      ]),
    );
    const fetchMock = vi.fn((input: string | URL | Request) =>
      Promise.resolve(
        new URL(String(input)).pathname === '/v1/token'
          ? jsonResponse({ accessToken: 'access', expiresInSeconds: 1800 })
          : jsonResponse({ results: [] }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const tokens = new AppleTokenManager({
      teamId: 'TEAM',
      keyId: 'KEY',
      loadPrivateKey: createSecretTextLoader('projects/p/secrets/s/versions/latest', () => ({
        accessSecretVersion,
      })),
    });
    const maps = new AppleMapsProvider({
      tokens,
      log: captureLogger().log,
    });
    await Promise.all([maps.search('a', LOOP), maps.search('b', LOOP)]);
    tokens.invalidate();
    await maps.search('c', LOOP);
    expect(accessSecretVersion).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/v1/token'))).toHaveLength(2);
  });
});
