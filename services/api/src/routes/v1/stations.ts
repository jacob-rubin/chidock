import { DEFAULT_THRESHOLD, MAX_THRESHOLD, StationMode } from '@chidock/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import {
  SnapshotMetaSchema,
  StationDtoSchema,
  ThresholdParamSchema,
  errorResponses,
} from '../../schemas.js';
import type { StationRepository } from '../../stations/repository.js';
import { createStationService } from '../../services/stationService.js';

export interface StationRoutesOptions {
  stationRepository: StationRepository;
  now: () => Date;
}

const ModeSchema = z
  .enum(StationMode)
  .describe('pickup counts available bikes; dropoff counts open docks');

const MinSchema = ThresholdParamSchema.describe(
  'Threshold N: minimum bikes (pickup) or open docks (dropoff)',
);

// The home map asks for min=0 to draw empty stations; trips still need at least 1.
const NearbyMinSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(MAX_THRESHOLD)
  .default(DEFAULT_THRESHOLD)
  .describe(
    'Threshold N: minimum bikes (pickup) or open docks (dropoff); 0 includes empty stations',
  );

const NearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  mode: ModeSchema,
  min: NearbyMinSchema,
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

const NearbyResponseSchema = z.object({
  stations: z.array(StationDtoSchema),
  snapshot: SnapshotMetaSchema,
});

const StationParamsSchema = z.object({ id: z.string().min(1) });

const StationQuerySchema = z.object({ mode: ModeSchema.optional(), min: MinSchema });

const StationResponseSchema = z.object({
  station: StationDtoSchema,
  snapshot: SnapshotMetaSchema,
});

export const stationRoutes: FastifyPluginAsyncZod<StationRoutesOptions> = async (app, options) => {
  const stations = createStationService(options);

  app.get(
    '/stations/nearby',
    {
      schema: {
        summary: 'Nearest stations meeting the threshold',
        description:
          'Usable stations (renting or returning, reported within 60 minutes) with at least min bikes or docks, nearest first by straight-line distance.',
        querystring: NearbyQuerySchema,
        response: { 200: NearbyResponseSchema, ...errorResponses(400, 503) },
      },
    },
    async (request) => stations.findNearby(request.query, request.log),
  );

  app.get(
    '/stations/:id',
    {
      schema: {
        summary: 'Re-check one station',
        description:
          'Live counts for one station. meetsThreshold is present only when mode is given.',
        params: StationParamsSchema,
        querystring: StationQuerySchema,
        response: { 200: StationResponseSchema, ...errorResponses(400, 404, 503) },
      },
    },
    async (request) => stations.getStation(request.params.id, request.query, request.log),
  );
};
