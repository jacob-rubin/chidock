import rateLimit from '@fastify/rate-limit';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { appCheckHook, type AppCheckVerifier } from '../../appCheck.js';
import type { ApiConfig } from '../../config.js';
import { ApiError, ErrorCode } from '../../errors.js';
import { errorResponses } from '../../schemas.js';
import type { SnapshotStore } from '../../snapshot/store.js';
import { stationRoutes } from './stations.js';

export interface V1Options {
  config: ApiConfig;
  snapshotStore: SnapshotStore;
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

  await app.register(rateLimit, {
    global: false,
    max: 60,
    timeWindow: '1 minute',
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: () => new ApiError(429, ErrorCode.RateLimited, 'Too many requests'),
  });
  // Rate limit before App Check so floods of bad tokens never reach verification.
  app.addHook('onRequest', app.rateLimit());
  app.addHook('onRequest', appCheckHook(options.appCheck, options.config.APP_CHECK_ENFORCED));

  await app.register(stationRoutes, { snapshotStore: options.snapshotStore, now: options.now });
};
