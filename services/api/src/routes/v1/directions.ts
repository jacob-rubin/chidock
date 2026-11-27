import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { MapsProvider } from '../../maps/types.js';
import { DirectionsResponseSchema, LatLngParamSchema, errorResponses } from '../../schemas.js';
import { createDirectionsService } from '../../services/directionsService.js';
import { LegKind } from '../../trip/types.js';

export interface DirectionsRoutesOptions {
  maps: MapsProvider;
}

const DirectionsQuerySchema = z.object({
  from: LatLngParamSchema.describe('Start as "lat,lng"'),
  to: LatLngParamSchema.describe('End as "lat,lng"'),
  mode: z.enum(LegKind).describe('walk uses walking directions; ride uses cycling directions'),
});

export const directionsRoutes: FastifyPluginAsyncZod<DirectionsRoutesOptions> = async (
  app,
  options,
) => {
  const service = createDirectionsService(options);

  app.get(
    '/directions',
    {
      schema: {
        summary: 'Directions for one leg',
        description:
          'One walk or ride leg from from to to, for trip-mode reroutes. The points must be at most 25 km apart.',
        querystring: DirectionsQuerySchema,
        response: { 200: DirectionsResponseSchema, ...errorResponses(400, 502) },
      },
    },
    async (request) => service.directions(request.query),
  );
};
