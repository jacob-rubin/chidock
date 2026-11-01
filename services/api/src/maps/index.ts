import type { FastifyBaseLogger } from 'fastify';

import { ConfigError, MapsProviderKind, type ApiConfig } from '../config.js';
import { AppleMapsProvider } from './apple/client.js';
import { createSecretTextLoader, type SecretAccessClient } from './apple/secret.js';
import { AppleTokenManager } from './apple/token.js';
import { FakeMapsProvider } from './fake.js';
import { DEFAULT_SEARCH_CACHE, withSearchCache } from './searchCache.js';
import type { MapsProvider } from './types.js';

export {
  MapsUpstreamError,
  TransportType,
  type Directions,
  type MapsProvider,
  type Place,
  type RouteStep,
} from './types.js';

export interface MapsProviderDeps {
  fetchImpl?: typeof fetch;
  createSecretClient?: () => SecretAccessClient;
}

/** The Apple key is read on the first maps call, so startup never needs Secret Manager. */
export function createMapsProvider(
  config: ApiConfig,
  log: FastifyBaseLogger,
  deps: MapsProviderDeps = {},
): MapsProvider {
  if (config.MAPS_PROVIDER === MapsProviderKind.Fake) {
    return withSearchCache(new FakeMapsProvider(log), DEFAULT_SEARCH_CACHE);
  }
  const { APPLE_MAPS_TEAM_ID: teamId, APPLE_MAPS_KEY_ID: keyId } = config;
  const secretName = config.APPLE_MAPS_KEY_SECRET;
  if (!teamId || !keyId || !secretName) {
    throw new ConfigError('Apple Maps configuration is incomplete');
  }
  const tokens = new AppleTokenManager({
    teamId,
    keyId,
    loadPrivateKey: createSecretTextLoader(secretName, deps.createSecretClient),
    fetchImpl: deps.fetchImpl,
  });
  const apple = new AppleMapsProvider({ tokens, log, fetchImpl: deps.fetchImpl });
  return withSearchCache(apple, DEFAULT_SEARCH_CACHE);
}
