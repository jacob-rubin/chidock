import type { FastifyBaseLogger } from 'fastify';

import { MapsProviderKind, type ApiConfig } from '../config.js';
import { AppleMapsProvider } from './apple/client.js';
import { createSecretTextLoader, type SecretAccessClient } from './apple/secret.js';
import { AppleTokenManager } from './apple/token.js';
import { FakeMapsProvider } from './fake.js';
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
  createSecretClient?: () => SecretAccessClient;
}

/** The Apple key is read on the first maps call, so startup never needs Secret Manager. */
export function createMapsProvider(
  config: ApiConfig,
  log: FastifyBaseLogger,
  deps: MapsProviderDeps = {},
): MapsProvider {
  if (config.MAPS_PROVIDER === MapsProviderKind.Fake) {
    return new FakeMapsProvider(log);
  }
  const tokens = new AppleTokenManager({
    teamId: config.APPLE_MAPS_TEAM_ID,
    keyId: config.APPLE_MAPS_KEY_ID,
    loadPrivateKey: createSecretTextLoader(config.APPLE_MAPS_KEY_SECRET, deps.createSecretClient),
  });
  return new AppleMapsProvider({ tokens, log });
}
