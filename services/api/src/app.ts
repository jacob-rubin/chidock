import swagger from '@fastify/swagger';
import Fastify, { LogController, type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';

import { APP_CHECK_HEADER_NAME, type AppCheckVerifier } from './appCheck.js';
import type { ApiConfig } from './config.js';
import { registerErrorHandling } from './errors.js';
import { loggerOptions, registerRequestLogging } from './logging.js';
import { createMapsProvider } from './maps/index.js';
import type { MapsProvider } from './maps/types.js';
import { healthRoutes } from './routes/health.js';
import { v1Routes } from './routes/v1/index.js';
import type { StationRepository } from './stations/repository.js';

export interface AppDeps {
  config: ApiConfig;
  stationRepository: StationRepository;
  appCheck: AppCheckVerifier;
  /** Defaults to the provider MAPS_PROVIDER selects, logging through the app's logger. */
  maps?: MapsProvider;
  now?: () => Date;
  logStream?: NodeJS.WritableStream;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;
  const app = Fastify({
    // Trust only the immediate peer (Cloud Run's front end), so the client IP is the last
    // X-Forwarded-For entry. Fastify 5.12+ treats a numeric hop count as "trust nothing".
    trustProxy: (_address, hop) => hop === 0,
    // Fastify's own request, error, and not-found lines include URLs; logging.ts writes ours.
    logController: new LogController({ disableRequestLogging: true }),
    logger: loggerOptions(config, deps.logStream),
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);
  registerRequestLogging(app);
  if (!config.APP_CHECK_ENFORCED) {
    app.log.warn({ event: 'app_check_disabled' }, 'App Check enforcement is disabled');
  }

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: { title: 'ChiDock API', version: config.APP_VERSION },
      components: {
        securitySchemes: {
          AppCheck: { type: 'apiKey', in: 'header', name: APP_CHECK_HEADER_NAME },
        },
      },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  await app.register(healthRoutes, { version: config.APP_VERSION });
  await app.register(v1Routes, {
    prefix: '/v1',
    config,
    stationRepository: deps.stationRepository,
    maps: deps.maps ?? createMapsProvider(config, app.log),
    appCheck: deps.appCheck,
    now: deps.now ?? (() => new Date()),
  });
  return app;
}
