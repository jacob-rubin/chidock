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

const PlacesResponseSchema = z.object({ places: z.array(PlaceSchema) });

/** 1 to 5 comma-separated IDs. Apple treats them as opaque, so only their length is checked. */
const PLACE_IDS_PATTERN = /^[^,]{1,200}(,[^,]{1,200}){0,4}$/;

const LookupQuerySchema = z.object({
  ids: z
    .string()
    .regex(PLACE_IDS_PATTERN)
    .transform((ids) => [...new Set(ids.split(','))])
    .describe('Up to 5 Apple Place IDs, separated by commas'),
});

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
        response: { 200: PlacesResponseSchema, ...errorResponses(400, 502) },
      },
    },
    async (request) => ({
      places: await translateMapsErrors(maps.search(request.query.q, request.query.near)),
    }),
  );

  app.get(
    '/places',
    {
      schema: {
        summary: 'Look up saved places',
        description:
          'Current details for each Place ID, in the order given. IDs that no longer have a place are left out.',
        querystring: LookupQuerySchema,
        response: { 200: PlacesResponseSchema, ...errorResponses(400, 502) },
      },
    },
    async (request) => ({
      places: await translateMapsErrors(maps.lookup(request.query.ids)),
    }),
  );
};
