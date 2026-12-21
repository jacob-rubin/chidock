import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { ApiError, ErrorCode } from '../../errors.js';
import { translateMapsErrors } from '../../maps/errors.js';
import { inChicagoArea, MAX_PLACES } from '../../maps/placeSearch.js';
import type { MapsProvider } from '../../maps/types.js';
import { NearParamSchema, PlaceSchema, errorResponses } from '../../schemas.js';

export interface PlaceRoutesOptions {
  maps: MapsProvider;
}

const LOOP = NearParamSchema.parse(undefined);

const SearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100).describe('Search text'),
  near: NearParamSchema.transform((near) => (inChicagoArea(near) ? near : LOOP)).describe(
    'Bias results toward this "lat,lng". Missing or out-of-area points default to the Loop.',
  ),
});

const SearchResponseSchema = z.object({ places: z.array(PlaceSchema) });

export const SEARCH_RATE_LIMIT = { max: 20, timeWindow: '1 minute' };

export const placeRoutes: FastifyPluginAsyncZod<PlaceRoutesOptions> = async (app, { maps }) => {
  // Search is the costliest Apple Maps call, so it has its own limit on top of the v1 limit.
  // A route-level config.rateLimit would replace the v1 limiter rather than add to it.
  const searchLimit = app.createRateLimit(SEARCH_RATE_LIMIT);

  app.get(
    '/places/search',
    {
      onRequest: async (request, reply) => {
        const limit = await searchLimit(request);
        if (!limit.isAllowed && limit.isExceeded) {
          reply.header('retry-after', limit.ttlInSeconds);
          throw new ApiError(429, ErrorCode.RateLimited, 'Too many requests');
        }
      },
      schema: {
        summary: 'Search for a destination',
        description: `Up to ${MAX_PLACES} Chicago-area places matching q.`,
        querystring: SearchQuerySchema,
        response: { 200: SearchResponseSchema, ...errorResponses(400, 502) },
      },
    },
    async (request) => ({
      places: await translateMapsErrors(maps.search(request.query.q, request.query.near)),
    }),
  );
};
