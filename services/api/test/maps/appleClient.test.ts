import { LOOP } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { AppleMapsProvider } from '../../src/maps/apple/client.js';
import { createSecretTextLoader } from '../../src/maps/apple/secret.js';
import { AppleTokenManager } from '../../src/maps/apple/token.js';
import { MapsUpstreamError, TransportType } from '../../src/maps/types.js';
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

const autocompleteResult = (
  displayLines: string[],
  completionUrl: string,
  location?: { latitude: number; longitude: number },
) => ({
  displayLines,
  completionUrl,
  ...(location ? { location } : {}),
});

const unlocated = (name: string) => autocompleteResult([name], '/v1/search?q=place');

const located = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    autocompleteResult([`Located ${i}`], '/v1/search?q=place', {
      latitude: 41.88 + i * 0.001,
      longitude: -87.62,
    }),
  );

const searchResult = (name: string, lines?: string[], coordinate = NAVY_PIER) => ({
  name,
  coordinate: { latitude: coordinate.lat, longitude: coordinate.lng },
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
  it('calls /v1/searchAutocomplete with Chicago region, userLocation, and Address,Poi filter', async () => {
    const { maps, fetchMock } = setup(jsonResponse({ results: [] }), jsonResponse({ results: [] }));
    await maps.search('navy pier', LOOP);
    const request = requestOf(fetchMock);
    expect(request.url.origin + request.url.pathname).toBe(
      'https://maps-api.apple.com/v1/searchAutocomplete',
    );
    expect(request.url.search).toContain('searchRegion=42.08,-87.52,41.64,-87.94');
    expect(request.url.search).toContain(`userLocation=${LOOP.lat},${LOOP.lng}`);
    expect(request.url.search).toContain('resultTypeFilter=Address,Poi');
    expect(request.url.search).not.toContain('searchLocation=');
    expect(request.url.search).not.toContain('%2C');
    expect(request.params).toEqual({
      q: 'navy pier',
      searchRegion: '42.08,-87.52,41.64,-87.94',
      searchRegionPriority: 'required',
      userLocation: `${LOOP.lat},${LOOP.lng}`,
      resultTypeFilter: 'Address,Poi',
      limitToCountries: 'US',
      lang: 'en-US',
    });
    expect(request.authorization).toBe('Bearer access-0');
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns 3-5 Chicago places directly in 1 call when inline locations are present', async () => {
    const results = [
      autocompleteResult(['Outside Place', 'Copenhagen, Denmark'], '/v1/search?q=outside', {
        latitude: 55.68,
        longitude: 12.57,
      }),
      autocompleteResult(
        ['600 E Grand Ave', 'Chicago, IL 60611', 'United States'],
        '/v1/search?q=600%20E%20Grand',
        { latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng },
      ),
      autocompleteResult(['600 E Randolph St'], '/v1/search?q=600%20E%20Randolph', {
        latitude: 41.8846,
        longitude: -87.6138,
      }),
      autocompleteResult(
        ['600 E Grand Ave', 'Chicago, IL 60611', 'United States'],
        '/v1/search?q=600%20E%20Grand%20dup',
        { latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng },
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        autocompleteResult([`Extra ${i}`, 'Chicago, IL'], `/v1/search?q=extra-${i}`, {
          latitude: 41.88 + i * 0.001,
          longitude: -87.62,
        }),
      ),
    ];
    const { maps, fetchMock } = setup(jsonResponse({ results }));
    const places = await maps.search('600 e', LOOP);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(places).toHaveLength(5);
    expect(places.slice(0, 2)).toEqual([
      {
        name: '600 E Grand Ave',
        address: 'Chicago, IL 60611, United States',
        ...NAVY_PIER,
      },
      { name: '600 E Randolph St', address: null, lat: 41.8846, lng: -87.6138 },
    ]);
  });

  it('resolves completionUrl in parallel preserving query params and rank order when location is omitted', async () => {
    const p1 = { lat: 41.8917, lng: -87.6086 };
    const p2 = { lat: 41.8789, lng: -87.6359 };
    const p3 = { lat: 41.8826, lng: -87.6226 };
    const autocomplete = [
      autocompleteResult(['First Unlocated', 'Chicago, IL'], '/v1/search?q=first&metadata=m1'),
      autocompleteResult(['Second Inline', 'Chicago, IL'], '/v1/search?q=second', {
        latitude: p2.lat,
        longitude: p2.lng,
      }),
      autocompleteResult(
        ['Third Unlocated', 'Chicago, IL'],
        '/v1/search?q=third&metadata=m3&lang=en-US',
      ),
    ];
    const { maps, fetchMock } = setup(
      jsonResponse({ results: autocomplete }),
      jsonResponse({
        results: [
          { id: 'opaque', ...searchResult('First Unlocated', ['100 Main St', 'Chicago, IL'], p1) },
        ],
      }),
      jsonResponse({
        results: [searchResult('Third Unlocated', ['300 State St', 'Chicago, IL'], p3)],
      }),
    );
    const places = await maps.search('chi', LOOP);
    expect(places[0]?.applePlaceId).toBe('opaque');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(requestOf(fetchMock, 1).url.pathname).toBe('/v1/search');
    expect(requestOf(fetchMock, 1).params).toEqual({ q: 'first', metadata: 'm1', lang: 'en-US' });
    expect(requestOf(fetchMock, 2).params).toEqual({ q: 'third', metadata: 'm3', lang: 'en-US' });
    expect(places.map((p) => p.name)).toEqual([
      'First Unlocated',
      'Second Inline',
      'Third Unlocated',
    ]);
  });

  it('does not resolve completionUrl when 5 inline Chicago matches are already present', async () => {
    const results = [
      ...Array.from({ length: 5 }, (_, i) =>
        autocompleteResult([`Located ${i}`], `/v1/search?q=loc-${i}`, {
          latitude: 41.88 + i * 0.001,
          longitude: -87.62,
        }),
      ),
      autocompleteResult(['Unlocated 6'], '/v1/search?q=unloc-6'),
    ];
    const { maps, fetchMock } = setup(jsonResponse({ results }));
    const places = await maps.search('loc', LOOP);
    expect(places).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('resolves an unlocated top result ahead of 5 inline Chicago matches', async () => {
    const { maps, fetchMock } = setup(
      jsonResponse({ results: [unlocated('Willis Tower'), ...located(5)] }),
      jsonResponse({ results: [searchResult('Willis Tower')] }),
    );
    const places = await maps.search('willis', LOOP);
    expect(places.map((place) => place.name)).toEqual([
      'Willis Tower',
      'Located 0',
      'Located 1',
      'Located 2',
      'Located 3',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('looks up only as many unlocated results as the list still needs', async () => {
    const holes = Array.from({ length: 6 }, (_, i) => unlocated(`Hole ${i}`));
    const { maps, fetchMock } = setup(
      jsonResponse({ results: [...located(4), ...holes] }),
      ...holes.map((_, i) => jsonResponse({ results: [searchResult(`Hole ${i}`)] })),
    );
    const places = await maps.search('loc', LOOP);
    expect(places).toHaveLength(5);
    expect(places.at(-1)?.name).toBe('Hole 0');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fills a gap with one more batch, then stops with the places it has', async () => {
    const resolved = (name: string, lat: number, lng: number) =>
      jsonResponse({ results: [searchResult(name, undefined, { lat, lng })] });
    const { maps, fetchMock } = setup(
      jsonResponse({ results: Array.from({ length: 10 }, (_, i) => unlocated(`Hole ${i}`)) }),
      resolved('Hole 0', 41.88, -87.62),
      resolved('Gary', 41.6, -87.34),
      resolved('Hole 2', 41.882, -87.62),
      resolved('Hole 3', 41.883, -87.62),
      resolved('Hole 4', 41.884, -87.62),
      resolved('Hammond', 41.58, -87.5),
    );
    const places = await maps.search('hole', LOOP);
    expect(places.map((place) => place.name)).toEqual(['Hole 0', 'Hole 2', 'Hole 3', 'Hole 4']);
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });

  it('fails the search when one completion lookup fails', async () => {
    const { maps } = setup(
      jsonResponse({ results: [unlocated('Willis Tower'), ...located(2)] }),
      new Response(null, { status: 500 }),
    );
    expectScrubbed(await maps.search('willis', LOOP).catch((e: unknown) => e));
  });

  it.each([
    ['off-origin', 'https://evil.example/v1/search?q=x'],
    ['malformed', 'https://'],
  ])('rejects an %s completionUrl without sending a request to it', async (_kind, url) => {
    const autocomplete = [autocompleteResult(['Evil'], url)];
    const { maps, fetchMock } = setup(jsonResponse({ results: autocomplete }));
    const error = await maps.search('evil', LOOP).catch((e: unknown) => e);
    expectScrubbed(error);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to /v1/search when /v1/searchAutocomplete yields no Chicago matches', async () => {
    const { maps, fetchMock } = setup(
      jsonResponse({
        results: [
          autocompleteResult(['Outside'], '/v1/search?q=outside', {
            latitude: 55.68,
            longitude: 12.57,
          }),
        ],
      }),
      jsonResponse({
        results: [searchResult('Navy Pier', ['600 E Grand Ave', 'Chicago, IL 60611'])],
      }),
    );
    const places = await maps.search('navy', LOOP);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestOf(fetchMock, 1).url.pathname).toBe('/v1/search');
    expect(requestOf(fetchMock, 1).params).toEqual({
      q: 'navy',
      searchRegion: '42.08,-87.52,41.64,-87.94',
      searchRegionPriority: 'required',
      limitToCountries: 'US',
      lang: 'en-US',
    });
    expect(places).toEqual([
      { name: 'Navy Pier', address: '600 E Grand Ave, Chicago, IL 60611', ...NAVY_PIER },
    ]);
  });

  it('treats a response without results as no places', async () => {
    const { maps } = setup(jsonResponse({}), jsonResponse({}));
    expect(await maps.search('navy', LOOP)).toEqual([]);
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
      new MapsUpstreamError('No route found'),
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
    const { maps, logs } = setup(
      jsonResponse({ results: [] }),
      jsonResponse({ results: [] }),
      jsonResponse({}, 500),
    );
    await maps.search('navy', LOOP);
    await maps.directions(LOOP, NAVY_PIER, TransportType.Walking).catch(() => undefined);
    expect(logs.entries().filter((e) => e.event === 'maps_request')).toEqual([
      expect.objectContaining({ provider: 'apple', operation: 'search', outcome: 'ok' }),
      expect.objectContaining({ provider: 'apple', operation: 'directions', outcome: 'error' }),
    ]);
    expect(logs.text).not.toMatch(/navy|41\.8|87\.6|maps-api/i);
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
