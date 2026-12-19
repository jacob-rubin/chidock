import { describe, expect, it, vi } from 'vitest';

import { E2eFailure, FailureCode } from '../../src/failure.js';
import { APP_CHECK_HEADER, createApiClient, expectError, expectStatus } from '../../src/http.js';
import { caught, caughtSync, expectNoLeaks, ok } from './helpers.js';

const BASE_URL = new URL('https://chidock-api.example.run.app');
const TOKEN = 'TOKEN-SENTINEL-1234';

type Handler = (url: URL, init: RequestInit) => Promise<Response>;

function client(handler: Handler) {
  const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) =>
    handler(new URL(String(input)), init ?? {}),
  );
  vi.stubGlobal('fetch', fetchMock);
  const appCheckToken = vi.fn(async () => TOKEN);
  return {
    fetch: fetchMock,
    appCheckToken,
    api: createApiClient({ baseUrl: BASE_URL, appCheckToken }),
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('createApiClient', () => {
  it('sends the query and the App Check token and returns the parsed response', async () => {
    const { fetch, api } = client(async () => json({ ok: true }, 201));
    const response = await api.get('/v1/trip', { query: { from: '1,2', to: '3,4' } });

    expect(response).toEqual({ status: 201, contentType: 'application/json', body: { ok: true } });
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe('https://chidock-api.example.run.app/v1/trip?from=1%2C2&to=3%2C4');
    expect(new Headers(init?.headers).get(APP_CHECK_HEADER)).toBe(TOKEN);
  });

  it('omits the token when appCheck is false', async () => {
    const { fetch, appCheckToken, api } = client(async () => json({}));
    await api.get('/health', { appCheck: false });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new Headers(fetch.mock.calls[0]![1]?.headers).has(APP_CHECK_HEADER)).toBe(false);
    expect(appCheckToken).not.toHaveBeenCalled();
  });

  it('returns an undefined body for non-JSON responses', async () => {
    const { api } = client(async () => new Response('<html>', { status: 502 }));
    expect(await api.get('/health')).toMatchObject({ status: 502, body: undefined });
  });

  it('maps a timeout to REQUEST_TIMEOUT without request details', async () => {
    const { api } = client(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const error = await caught(api.get('/v1/trip', { query: { q: 'navy' }, timeoutMs: 5 }));
    expect(error).toBeInstanceOf(E2eFailure);
    expect(error.message).toBe(FailureCode.RequestTimeout);
    expect(error.cause).toBeUndefined();
    expectNoLeaks(`${error.message} ${error.stack}`);
  });

  it('maps other fetch errors to REQUEST_FAILED without their text', async () => {
    const { api } = client(async (url) => {
      throw new TypeError(`fetch failed for ${url} with ${TOKEN}`);
    });
    const error = await caught(api.get('/v1/places/search', { query: { q: 'navy' } }));
    expect(error.message).toBe(FailureCode.RequestFailed);
    expect(error.cause).toBeUndefined();
    expectNoLeaks(`${error.message} ${error.stack}`);
  });
});

describe('response expectations', () => {
  it('checks the status', () => {
    expect(() => expectStatus(ok({}), 200)).not.toThrow();
    expect(caughtSync(() => expectStatus(ok({}, 503), 200)).message).toBe(
      FailureCode.UnexpectedStatus,
    );
  });

  it('checks the status and the API error code', () => {
    const body = { error: { code: 'STATION_NOT_FOUND', message: 'Station not found' } };
    expect(() => expectError(ok(body, 404), 404, 'STATION_NOT_FOUND')).not.toThrow();
    expect(caughtSync(() => expectError(ok(body, 200), 404, 'STATION_NOT_FOUND')).message).toBe(
      FailureCode.UnexpectedStatus,
    );
    expect(caughtSync(() => expectError(ok(body, 404), 404, 'NOT_FOUND')).message).toBe(
      FailureCode.UnexpectedErrorCode,
    );
  });
});
