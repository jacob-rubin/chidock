import { LOOP } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { MapsProviderKind, loadConfig } from '../../src/config.js';
import { createMapsProvider } from '../../src/maps/index.js';
import { TransportType } from '../../src/maps/types.js';
import { captureLogger } from '../helpers.js';

const BASE_ENV = { SNAPSHOT_STORE: 'file', APP_CHECK_ENFORCED: 'false' };

describe('createMapsProvider', () => {
  it('builds the cached fake provider by default', async () => {
    const { log, logs } = captureLogger();
    const maps = createMapsProvider(loadConfig(BASE_ENV), log);
    expect(maps.name).toBe(MapsProviderKind.Fake);
    expect((await maps.search('navy', LOOP)).map((p) => p.name)).toEqual(['Navy Pier']);
    await maps.search(' NAVY ', LOOP);
    const searches = logs.entries().filter((e) => e.operation === 'search');
    expect(searches).toHaveLength(1);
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
    const fetchImpl = vi.fn();
    const createSecretClient = vi.fn();
    const maps = createMapsProvider(config, captureLogger().log, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      createSecretClient,
    });
    expect(maps.name).toBe(MapsProviderKind.Apple);
    expect(createSecretClient).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('loads the Apple key from the configured secret on first use', async () => {
    const config = loadConfig({
      ...BASE_ENV,
      MAPS_PROVIDER: 'apple',
      APPLE_MAPS_TEAM_ID: 'TEAM',
      APPLE_MAPS_KEY_ID: 'KEY',
      APPLE_MAPS_KEY_SECRET: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
    const accessSecretVersion = vi.fn(() => Promise.reject(new Error('PERMISSION_DENIED')));
    const maps = createMapsProvider(config, captureLogger().log, {
      fetchImpl: vi.fn() as unknown as typeof fetch,
      createSecretClient: () => ({ accessSecretVersion }),
    });
    await expect(maps.search('navy', LOOP)).rejects.toThrow('Apple Maps private key unavailable');
    expect(accessSecretVersion).toHaveBeenCalledWith({
      name: 'projects/p/secrets/apple-maps-private-key/versions/latest',
    });
  });
});
