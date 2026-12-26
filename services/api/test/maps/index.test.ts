import { LOOP } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { MapsProviderKind, loadConfig } from '../../src/config.js';
import { createMapsProvider } from '../../src/maps/index.js';
import { TransportType } from '../../src/maps/types.js';
import { captureLogger } from '../helpers.js';
import { jsonResponse, testKeys } from './appleKeys.js';

const BASE_ENV = { APP_CHECK_ENFORCED: 'false' };

describe('createMapsProvider', () => {
  it('builds the fake provider by default and never keeps searches', async () => {
    const { log, logs } = captureLogger();
    const maps = createMapsProvider(loadConfig(BASE_ENV), log);
    expect(maps.name).toBe(MapsProviderKind.Fake);
    expect((await maps.search('navy', LOOP)).map((p) => p.name)).toEqual(['Navy Pier']);
    await maps.search('navy', LOOP);
    const searches = logs.entries().filter((e) => e.operation === 'search');
    expect(searches).toHaveLength(2);
    expect((await maps.directions(LOOP, LOOP, TransportType.Walking)).distanceMeters).toBe(0);
  });

  it('builds the Apple provider without touching Secret Manager or the network', () => {
    const config = loadConfig({
      ...BASE_ENV,
      MAPS_PROVIDER: 'apple',
      APPLE_MAPS_TEAM_ID: 'TEAM',
      APPLE_MAPS_KEY_ID: 'KEY',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const createSecretClient = vi.fn();
    const maps = createMapsProvider(config, captureLogger().log, {
      createSecretClient,
    });
    expect(maps.name).toBe(MapsProviderKind.Apple);
    expect(createSecretClient).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks Apple again for a repeated search', async () => {
    const { privatePem } = await testKeys();
    const config = loadConfig({
      ...BASE_ENV,
      MAPS_PROVIDER: 'apple',
      APPLE_MAPS_TEAM_ID: 'TEAM',
      APPLE_MAPS_KEY_ID: 'KEY',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    const navyPier = {
      displayLines: ['Navy Pier'],
      completionUrl: '/v1/search?q=navy',
      location: { latitude: 41.8917, longitude: -87.6086 },
    };
    const fetchMock = vi.fn(async (url: URL | string) =>
      new URL(url).pathname === '/v1/token'
        ? jsonResponse({ accessToken: 'access', expiresInSeconds: 1800 })
        : jsonResponse({ results: [navyPier] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const maps = createMapsProvider(config, captureLogger().log, {
      createSecretClient: () => ({
        accessSecretVersion: () => Promise.resolve([{ payload: { data: privatePem } }]),
      }),
    });
    expect(await maps.search('navy', LOOP)).toHaveLength(1);
    expect(await maps.search('navy', LOOP)).toHaveLength(1);
    const searches = fetchMock.mock.calls.filter(
      ([url]) => new URL(url).pathname === '/v1/searchAutocomplete',
    );
    expect(searches).toHaveLength(2);
  });

  it('loads the Apple key from the configured secret on first use', async () => {
    const config = loadConfig({
      ...BASE_ENV,
      MAPS_PROVIDER: 'apple',
      APPLE_MAPS_TEAM_ID: 'TEAM',
      APPLE_MAPS_KEY_ID: 'KEY',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    vi.stubGlobal('fetch', vi.fn());
    const accessSecretVersion = vi.fn(() => Promise.reject(new Error('PERMISSION_DENIED')));
    const maps = createMapsProvider(config, captureLogger().log, {
      createSecretClient: () => ({ accessSecretVersion }),
    });
    await expect(maps.search('navy', LOOP)).rejects.toThrow('Apple Maps private key unavailable');
    expect(accessSecretVersion).toHaveBeenCalledWith({
      name: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
  });
});
