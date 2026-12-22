import { describe, expect, it, vi } from 'vitest';

import { runSmoke, runSmokeFromEnv, type SmokeDeps } from '../../scripts/smoke/checks.js';
import type { SmokeConfig } from '../../scripts/smoke/config.js';
import { API_URL, MINT_CONFIG } from './fixtures.js';

const TOKEN = 'minted-app-check-token';

const APP_CHECK_CONFIG: SmokeConfig = {
  apiUrl: new URL(API_URL),
  appCheck: MINT_CONFIG,
  maxSnapshotAgeSeconds: 600,
};
const OPEN_CONFIG: SmokeConfig = { ...APP_CHECK_CONFIG, appCheck: null };

type Route = (url: URL) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

interface Call {
  path: string;
  params: Record<string, string>;
  token: string | null;
}

/** A fake API; /v1 routes demand the minted token unless enforce is false. */
function fakeApi(options: { enforce?: boolean; routes?: Record<string, Route> } = {}) {
  const calls: Call[] = [];
  const routes: Record<string, Route> = {
    '/health': () => json(200, { ok: true, version: 'test-version' }),
    '/v1/stations/nearby': () =>
      json(200, { stations: [{ id: 'a' }, { id: 'b' }], snapshot: { ageSeconds: 37 } }),
    '/v1/trip': () => json(200, { outcome: 'ok' }),
    '/v1/places/search': () => json(200, { places: [] }),
    ...options.routes,
  };
  const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const token = new Headers(init?.headers).get('x-firebase-appcheck');
    calls.push({ path: url.pathname, params: Object.fromEntries(url.searchParams), token });
    if (options.enforce !== false && url.pathname.startsWith('/v1/') && token !== TOKEN) {
      return Promise.resolve(json(401, { error: { code: 'APP_CHECK_REQUIRED', message: 'x' } }));
    }
    const route = routes[url.pathname];
    return Promise.resolve(route ? route(url) : json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls };
}

function deps(overrides: Partial<SmokeDeps> = {}) {
  const lines: string[] = [];
  const mint = vi.fn(() => Promise.resolve(TOKEN));
  const smokeDeps: SmokeDeps = {
    mintAppCheckToken: mint,
    write: (line) => lines.push(line),
    ...overrides,
  };
  return { smokeDeps, lines, mint };
}

/** Coordinates, search text, tokens, and URLs must never reach the output. */
function expectSanitized(lines: string[]) {
  for (const line of lines) {
    expect(line).not.toMatch(/41\.8|87\.6|navy|http|localhost|run\.app|token-|minted/i);
  }
}

describe('runSmoke', () => {
  it('passes every check in order with App Check', async () => {
    const api = fakeApi();
    const { smokeDeps, lines, mint } = deps();

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(0);

    expect(lines).toEqual([
      'PASS health',
      'PASS app-check-required',
      'PASS nearby (stations=2, snapshotAge=37s)',
      'PASS trip (outcome=ok)',
      'PASS places-search',
    ]);
    expect(mint).toHaveBeenCalledExactlyOnceWith(APP_CHECK_CONFIG.appCheck);
    const nearby = { lat: '41.8781', lng: '-87.6298', mode: 'pickup' };
    expect(api.calls).toEqual([
      { path: '/health', params: {}, token: null },
      { path: '/v1/stations/nearby', params: nearby, token: null },
      { path: '/v1/stations/nearby', params: nearby, token: TOKEN },
      {
        path: '/v1/trip',
        params: { from: '41.8781,-87.6298', to: '41.8917,-87.6086' },
        token: TOKEN,
      },
      { path: '/v1/places/search', params: { q: 'navy' }, token: TOKEN },
    ]);
    expectSanitized(lines);
  });

  it('skips only minting and the 401 check when App Check is off', async () => {
    const api = fakeApi({ enforce: false });
    const { smokeDeps, lines, mint } = deps();

    await expect(runSmoke(OPEN_CONFIG, smokeDeps)).resolves.toBe(0);

    expect(lines).toEqual([
      'PASS health',
      'PASS nearby (stations=2, snapshotAge=37s)',
      'PASS trip (outcome=ok)',
      'PASS places-search',
    ]);
    expect(mint).not.toHaveBeenCalled();
    expect(api.calls.map((call) => call.token)).toEqual([null, null, null, null]);
  });

  it('accepts a walk_instead trip', async () => {
    fakeApi({ routes: { '/v1/trip': () => json(200, { outcome: 'walk_instead' }) } });
    const { smokeDeps, lines } = deps();

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(0);
    expect(lines).toContain('PASS trip (outcome=walk_instead)');
  });

  it('fails health when the API is not running', async () => {
    // The shape Node's fetch rejects with when nothing listens on the port.
    const refused = () =>
      Promise.reject(
        new TypeError('fetch failed', {
          cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8080'), {
            code: 'ECONNREFUSED',
          }),
        }),
      );
    vi.stubGlobal('fetch', refused);
    const { smokeDeps, lines } = deps();

    await expect(runSmoke(OPEN_CONFIG, smokeDeps)).resolves.toBe(1);

    expect(lines).toEqual(['FAIL health: request failed (ECONNREFUSED)']);
  });

  it('fails health on a timeout', async () => {
    const hanging = (_input: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    vi.stubGlobal('fetch', hanging);
    const { smokeDeps, lines } = deps({ timeoutMs: 10 });

    await expect(runSmoke(OPEN_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines).toEqual(['FAIL health: request timed out']);
  });

  it('fails health on an unhealthy response', async () => {
    fakeApi({ routes: { '/health': () => json(503, { ok: false }) } });
    const { smokeDeps, lines } = deps();

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines).toEqual(['FAIL health: expected 200 with ok: true, got 503']);
  });

  it('fails when /v1 answers without an App Check token', async () => {
    fakeApi({ enforce: false });
    const { smokeDeps, lines, mint } = deps();

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines).toEqual([
      'PASS health',
      'FAIL app-check-required: expected 401 APP_CHECK_REQUIRED, got 200',
    ]);
    expect(mint).not.toHaveBeenCalled();
  });

  it('reports minting failures without SDK messages and stops', async () => {
    const api = fakeApi();
    const error = Object.assign(new Error('signBlob denied for https://iam.example?token=secret'), {
      code: 'app-check/invalid-credential',
    });
    const { smokeDeps, lines } = deps({ mintAppCheckToken: () => Promise.reject(error) });

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines).toEqual([
      'PASS health',
      'PASS app-check-required',
      'FAIL app-check-token: token minting failed (app-check/invalid-credential)',
    ]);
    expect(api.calls).toHaveLength(2);
    expect(lines.join('\n')).not.toContain('secret');
  });

  it('names only the error type when a minting error has no safe code', async () => {
    fakeApi();
    const error = Object.assign(new TypeError('bad https://x?token=secret'), { code: 'a b c' });
    const { smokeDeps, lines } = deps({ mintAppCheckToken: () => Promise.reject(error) });

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines.at(-1)).toBe('FAIL app-check-token: token minting failed (TypeError)');
  });

  it.each([
    [
      'a stale nearby snapshot',
      '/v1/stations/nearby',
      200,
      { stations: [{}], snapshot: { ageSeconds: 900 } },
      'FAIL nearby: snapshot age 900s exceeds 600s',
    ],
    [
      'nearby without stations',
      '/v1/stations/nearby',
      200,
      { stations: [], snapshot: { ageSeconds: 5 } },
      'FAIL nearby: no stations returned',
    ],
    [
      'a nearby error status',
      '/v1/stations/nearby',
      503,
      { error: { code: 'SNAPSHOT_UNAVAILABLE' } },
      'FAIL nearby: expected 200, got 503',
    ],
    [
      'an unexpected trip outcome',
      '/v1/trip',
      200,
      { outcome: 'origin_outside_service_area' },
      'FAIL trip: unexpected outcome origin_outside_service_area',
    ],
    [
      'an unknown trip outcome, without echoing it',
      '/v1/trip',
      200,
      { outcome: '41.8781 navy' },
      'FAIL trip: unexpected outcome',
    ],
    [
      'a places-search upstream error',
      '/v1/places/search',
      502,
      {},
      'FAIL places-search: expected 200, got 502',
    ],
  ])('fails on %s', async (_name, path, status, body, expected) => {
    fakeApi({ routes: { [path]: () => json(status, body) } });
    const { smokeDeps, lines } = deps();

    await expect(runSmoke(APP_CHECK_CONFIG, smokeDeps)).resolves.toBe(1);
    expect(lines.at(-1)).toBe(expected);
    expectSanitized(lines);
  });
});

describe('runSmokeFromEnv', () => {
  it('fails before any request when App Check is expected but not configured', async () => {
    const api = fakeApi();
    const { smokeDeps, lines, mint } = deps();

    await expect(runSmokeFromEnv({ API_URL }, smokeDeps)).resolves.toBe(1);

    expect(lines).toEqual([
      'FAIL config: Invalid or missing configuration: FIREBASE_IOS_APP_ID, GCP_PROJECT_ID, SMOKE_SERVICE_ACCOUNT',
    ]);
    expect(api.calls).toEqual([]);
    expect(mint).not.toHaveBeenCalled();
  });

  it('runs the checks with configuration from the environment', async () => {
    fakeApi({ enforce: false });
    const { smokeDeps, lines } = deps();

    await expect(
      runSmokeFromEnv({ API_URL, SMOKE_EXPECT_APP_CHECK: 'false' }, smokeDeps),
    ).resolves.toBe(0);
    expect(lines).toHaveLength(4);
  });

  describe('waiting for new data', () => {
    const CUTOVER_MS = Date.parse('2026-12-22T00:00:00Z');

    /** Runs the wait on a fake clock; snapshots are fetched at these seconds after the cutover. */
    async function waitForSnapshots(...fetchedAtSeconds: number[]) {
      let elapsedSeconds = 0;
      const nearby = () => {
        const newest = Math.max(...fetchedAtSeconds.filter((at) => at <= elapsedSeconds));
        return json(200, {
          stations: [{ id: 'a' }],
          snapshot: { ageSeconds: elapsedSeconds - newest },
        });
      };
      fakeApi({ enforce: false, routes: { '/v1/stations/nearby': nearby } });
      const { smokeDeps, lines } = deps({
        now: () => CUTOVER_MS + elapsedSeconds * 1000,
        sleep: (ms) => {
          elapsedSeconds += ms / 1000;
          return Promise.resolve();
        },
      });
      const status = await runSmokeFromEnv(
        { API_URL, SMOKE_EXPECT_APP_CHECK: 'false', SMOKE_WAIT_FOR_NEW_DATA_SECONDS: '300' },
        smokeDeps,
      );
      expectSanitized(lines);
      return { status, lines, elapsedSeconds };
    }

    it('passes within two minutes when the next scheduled refresh works', async () => {
      const result = await waitForSnapshots(-5, 65);

      expect(result.status).toBe(0);
      expect(result.elapsedSeconds).toBeLessThanOrEqual(120);
      expect(result.lines.at(-1)).toBe('PASS new-data');
    });

    it('keeps waiting for a late refresh inside the limit', async () => {
      await expect(waitForSnapshots(-5, 245)).resolves.toMatchObject({ status: 0 });
    });

    it('fails within the limit when only older data exists', async () => {
      const result = await waitForSnapshots(-5);

      expect(result.status).toBe(1);
      expect(result.elapsedSeconds).toBeLessThanOrEqual(300);
      expect(result.lines.at(-1)).toBe('FAIL new-data: no new station data within 300s');
    });

    it('rejects data that a request to the previous version could have saved', async () => {
      await expect(waitForSnapshots(-5, 50)).resolves.toMatchObject({ status: 1 });
    });
  });
});
