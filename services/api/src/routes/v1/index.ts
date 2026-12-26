import { createHmac, randomBytes } from 'node:crypto';

import rateLimit, { normalizeIP } from '@fastify/rate-limit';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { appCheckHook, type AppCheckVerifier } from '../../appCheck.js';
import type { ApiConfig } from '../../config.js';
import { ApiError, ErrorCode } from '../../errors.js';
import type { MapsProvider } from '../../maps/types.js';
import { errorResponses } from '../../schemas.js';
import type { StationRepository } from '../../stations/repository.js';
import { directionsRoutes } from './directions.js';
import { placeRoutes } from './places.js';
import { stationRoutes } from './stations.js';
import { tripRoutes } from './trip.js';

export interface V1Options {
  config: ApiConfig;
  stationRepository: StationRepository;
  maps: MapsProvider;
  appCheck: AppCheckVerifier;
  now: () => Date;
}

export const v1Routes: FastifyPluginAsyncZod<V1Options> = async (app, options) => {
  app.addHook('onRoute', (route) => {
    route.schema = {
      ...route.schema,
      security: [{ AppCheck: [] }],
      response: { ...errorResponses(401, 429), ...(route.schema?.response ?? {}) },
    };
  });

  // The limiter keeps keys after the window ends, so a raw IP would stay in memory.
  const ipKeySecret = randomBytes(32);
  await app.register(rateLimit, {
    global: false,
    max: 60,
    timeWindow: '1 minute',
    keyGenerator: (request) =>
      createHmac('sha256', ipKeySecret).update(normalizeIP(request.ip)).digest('base64url'),
    errorResponseBuilder: () => new ApiError(429, ErrorCode.RateLimited, 'Too many requests'),
  });
  // Rate limit before App Check so floods of bad tokens never reach verification.
  app.addHook('onRequest', app.rateLimit());
  app.addHook('onRequest', appCheckHook(options.appCheck, options.config.APP_CHECK_ENFORCED));

  await app.register(stationRoutes, {
    stationRepository: options.stationRepository,
    now: options.now,
  });
  await app.register(tripRoutes, {
    stationRepository: options.stationRepository,
    maps: options.maps,
    now: options.now,
  });
  await app.register(placeRoutes, { maps: options.maps });
  await app.register(directionsRoutes, { maps: options.maps });
};
