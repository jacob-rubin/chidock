import { jwtVerify, importSPKI, decodeProtectedHeader } from 'jose';
import { describe, expect, it, vi } from 'vitest';

import { AppleTokenManager } from '../../src/maps/apple/token.js';
import { MapsFailureReason, MapsUpstreamError } from '../../src/maps/types.js';
import { jsonResponse, testKeys } from './appleKeys.js';

const TEAM_ID = 'TEAM123456';
const KEY_ID = 'KEY1234567';
const START = new Date('2026-10-26T12:00:00Z');

async function setup(expiresInSeconds = 1800) {
  const { privatePem } = await testKeys();
  let clock = START;
  let issued = 0;
  const fetchMock = vi.fn((_url: string | URL | Request, _init?: RequestInit) => {
    issued += 1;
    return Promise.resolve(jsonResponse({ accessToken: `access-${issued}`, expiresInSeconds }));
  });
  vi.stubGlobal('fetch', fetchMock);
  const loadPrivateKey = vi.fn(() => Promise.resolve(privatePem));
  const tokens = new AppleTokenManager({
    teamId: TEAM_ID,
    keyId: KEY_ID,
    loadPrivateKey,
    now: () => clock,
  });
  const advance = (seconds: number) => {
    clock = new Date(clock.getTime() + seconds * 1000);
  };
  return { tokens, fetchMock, loadPrivateKey, advance };
}

function bearer(init: RequestInit | undefined): string {
  const value = new Headers(init?.headers).get('authorization') ?? '';
  expect(value).toMatch(/^Bearer /);
  return value.slice('Bearer '.length);
}

describe('AppleTokenManager', () => {
  it('exchanges an ES256 JWT signed with the private key at /v1/token', async () => {
    const { tokens, fetchMock } = await setup();
    expect(await tokens.getAccessToken()).toBe('access-1');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://maps-api.apple.com/v1/token');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    const jwt = bearer(init);
    expect(decodeProtectedHeader(jwt)).toEqual({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' });
    const publicKey = await importSPKI((await testKeys()).publicPem, 'ES256');
    const { payload } = await jwtVerify(jwt, publicKey, { currentDate: START });
    expect(payload.iss).toBe(TEAM_ID);
    expect(payload.iat).toBe(START.getTime() / 1000);
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(1800);
  });

  it('reuses the access token for sequential calls', async () => {
    const { tokens, fetchMock } = await setup();
    await tokens.getAccessToken();
    expect(await tokens.getAccessToken()).toBe('access-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shares one in-flight request between concurrent callers', async () => {
    const { tokens, fetchMock } = await setup();
    const results = await Promise.all([tokens.getAccessToken(), tokens.getAccessToken()]);
    expect(results).toEqual(['access-1', 'access-1']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes 60 seconds before the token expires', async () => {
    const { tokens, fetchMock, loadPrivateKey, advance } = await setup(1800);
    await tokens.getAccessToken();
    advance(1739);
    expect(await tokens.getAccessToken()).toBe('access-1');
    advance(1);
    expect(await tokens.getAccessToken()).toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(loadPrivateKey).toHaveBeenCalledTimes(1);
  });

  it('fetches a new token after invalidate()', async () => {
    const { tokens, fetchMock } = await setup();
    await tokens.getAccessToken();
    tokens.invalidate();
    expect(await tokens.getAccessToken()).toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws MapsUpstreamError on a non-2xx response and retries on the next call', async () => {
    const { tokens, fetchMock } = await setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'unauthorized' }, 401));
    const error = await tokens.getAccessToken().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MapsUpstreamError);
    expect((error as Error).message).toBe('Apple Maps token request failed (status 401)');
    expect(await tokens.getAccessToken()).toBe('access-1');
  });

  it('throws MapsUpstreamError on a network failure or malformed body', async () => {
    const { tokens, fetchMock } = await setup();
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(tokens.getAccessToken()).rejects.toThrow(
      new MapsUpstreamError('Apple Maps token request failed', MapsFailureReason.Network),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse({ token: 'x' }));
    await expect(tokens.getAccessToken()).rejects.toBeInstanceOf(MapsUpstreamError);
  });

  it('wraps a private key that cannot be loaded', async () => {
    const { tokens, loadPrivateKey } = await setup();
    loadPrivateKey.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
    await expect(tokens.getAccessToken()).rejects.toThrow(
      new MapsUpstreamError('Apple Maps private key unavailable', MapsFailureReason.Network),
    );
  });
});
