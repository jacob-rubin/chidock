import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { MapsProvider } from '../../maps/types.js';
import {
  LatLngParamSchema,
  ThresholdParamSchema,
  TripResponseSchema,
  errorResponses,
} from '../../schemas.js';
import { createTripService } from '../../services/tripService.js';
import type { StationRepository } from '../../stations/repository.js';

export interface TripRoutesOptions {
  stationRepository: StationRepository;
  maps: MapsProvider;
  now: () => Date;
}

const TripQuerySchema = z.object({
  from: LatLngParamSchema.describe('Origin as "lat,lng"'),
  to: LatLngParamSchema.describe('Destination as "lat,lng"'),
  minBikes: ThresholdParamSchema.describe('Minimum bikes at the pickup station'),
  minDocks: ThresholdParamSchema.describe('Minimum open docks at the dropoff station'),
});

export const tripRoutes: FastifyPluginAsyncZod<TripRoutesOptions> = async (app, options) => {
  const trip = createTripService(options);

  app.get(
    '/trip',
    {
      schema: {
        summary: 'Plan a bike trip',
        description:
          'Pickup station near from, dropoff station near to, and a walk, ride, walk route.',
        querystring: TripQuerySchema,
        response: { 200: TripResponseSchema, ...errorResponses(400, 502, 503) },
      },
    },
    async (request) => trip.planTrip(request.query, request.log),
  );
};
