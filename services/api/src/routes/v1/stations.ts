import {
  DEFAULT_THRESHOLD,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  StationMode,
  nearbyStations,
} from '@chidock/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { ApiError, ErrorCode } from '../../errors.js';
import { toSnapshotMeta, toStationDto } from '../../presenters.js';
import { SnapshotMetaSchema, StationDtoSchema, errorResponses } from '../../schemas.js';
import { requireSnapshot, type SnapshotStore } from '../../snapshot/store.js';

export interface StationRoutesOptions {
  snapshotStore: SnapshotStore;
  now: () => Date;
}

const ModeSchema = z
  .enum(StationMode)
  .describe('pickup counts available bikes; dropoff counts open docks');

const MinSchema = z.coerce
  .number()
  .int()
  .min(MIN_THRESHOLD)
  .max(MAX_THRESHOLD)
  .default(DEFAULT_THRESHOLD)
  .describe('Threshold N: minimum bikes (pickup) or open docks (dropoff)');

const NearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  mode: ModeSchema,
  min: MinSchema,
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
  const { snapshotStore } = options;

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
    async (request) => {
      const { lat, lng, mode, min, limit } = request.query;
      const snapshot = await requireSnapshot(snapshotStore, request.log);
      const now = options.now();
      const nowSeconds = Math.floor(now.getTime() / 1000);
      const stations = nearbyStations(
        mode,
        { lat, lng },
        min,
        snapshot.stations,
        nowSeconds,
        limit,
      );
      return {
        stations: stations.map(({ station, distanceMeters }) =>
          toStationDto(station, { distanceMeters, mode, min, now }),
        ),
        snapshot: toSnapshotMeta(snapshot, now),
      };
    },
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
    async (request) => {
      const { mode, min } = request.query;
      const snapshot = await requireSnapshot(snapshotStore, request.log);
      const station = snapshot.stations.find((s) => s.id === request.params.id);
      if (!station) throw new ApiError(404, ErrorCode.StationNotFound, 'Station not found');
      const now = options.now();
      return {
        station: mode ? toStationDto(station, { mode, min, now }) : toStationDto(station),
        snapshot: toSnapshotMeta(snapshot, now),
      };
    },
  );
};
