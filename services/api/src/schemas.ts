import { DEFAULT_THRESHOLD, MAX_THRESHOLD, MIN_THRESHOLD, SelectionWarning } from '@chidock/shared';
import { z } from 'zod';

import { ErrorCode } from './errors.js';
import { LegKind, TripOutcome } from './trip/types.js';

export const StationDtoSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    lat: z.number(),
    lng: z.number(),
    capacity: z.int(),
    bikes: z.int().describe('Available bikes, including e-bikes'),
    ebikes: z.int(),
    docks: z.int().describe('Open docks'),
    renting: z.boolean(),
    returning: z.boolean(),
    lastReportedAt: z.iso.datetime(),
    distanceMeters: z.int().optional().describe('Straight-line distance from the query point'),
    meetsThreshold: z
      .boolean()
      .optional()
      .describe('Present only when a mode is given: usable and at or above the threshold'),
  })
  .meta({ id: 'Station' });

export type StationDto = z.output<typeof StationDtoSchema>;

export const SnapshotMetaSchema = z
  .object({
    fetchedAt: z.iso.datetime(),
    ageSeconds: z.int(),
    stale: z.boolean().describe('True when the snapshot is more than 600 seconds old'),
  })
  .meta({ id: 'SnapshotMeta' });

export type SnapshotMeta = z.output<typeof SnapshotMetaSchema>;

export const ErrorResponseSchema = z
  .object({ error: z.object({ code: z.enum(ErrorCode), message: z.string() }) })
  .meta({ id: 'ErrorResponse' });

export function errorResponses<S extends number>(
  ...statuses: S[]
): Record<S, typeof ErrorResponseSchema> {
  return Object.fromEntries(statuses.map((s) => [s, ErrorResponseSchema])) as Record<
    S,
    typeof ErrorResponseSchema
  >;
}

const LAT_LNG_PATTERN = /^-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?$/;

/** The Loop, used to bias place search when the app sends no location. */
export const DEFAULT_NEAR = '41.8781,-87.6298';

const LatLngStringSchema = z
  .string()
  .regex(LAT_LNG_PATTERN)
  .describe('Coordinates as "lat,lng" in decimal degrees');

/** Range errors carry no values; validation messages name fields only. */
function toLatLng(value: string, ctx: z.RefinementCtx<string>): { lat: number; lng: number } {
  const [lat, lng] = value.split(',').map(Number) as [number, number];
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    ctx.addIssue({ code: 'custom', message: 'Coordinates out of range' });
    return z.NEVER;
  }
  return { lat, lng };
}

export const LatLngParamSchema = LatLngStringSchema.transform(toLatLng);
export const NearParamSchema = LatLngStringSchema.default(DEFAULT_NEAR).transform(toLatLng);

export const LatLngSchema = z.object({ lat: z.number(), lng: z.number() }).meta({ id: 'LatLng' });

export const ThresholdParamSchema = z.coerce
  .number()
  .int()
  .min(MIN_THRESHOLD)
  .max(MAX_THRESHOLD)
  .default(DEFAULT_THRESHOLD);

export const PlaceSchema = z
  .object({
    id: z
      .string()
      .nullable()
      .describe('Apple Place ID for looking the place up again, or null when it has none'),
    name: z.string(),
    address: z.string().nullable(),
    lat: z.number(),
    lng: z.number(),
  })
  .meta({ id: 'Place' });

export const LegSchema = z
  .object({
    kind: z.enum(LegKind),
    from: LatLngSchema,
    to: LatLngSchema,
    distanceMeters: z.int(),
    durationSeconds: z.int(),
    polyline: z.array(z.tuple([z.number(), z.number()])).describe('[lat, lng] points'),
    steps: z.array(
      z.object({
        instruction: z.string(),
        distanceMeters: z.number(),
        pathIndex: z.int().min(0).describe("Index in this leg's polyline where the step starts"),
      }),
    ),
  })
  .meta({ id: 'TripLeg' });

export const DirectionsResponseSchema = z.object({ leg: LegSchema });

export const TripResponseSchema = z
  .object({
    outcome: z
      .enum(TripOutcome)
      .describe('walk_instead and the outside-service-area outcomes have null stations'),
    pickup: StationDtoSchema.nullable(),
    dropoff: StationDtoSchema.nullable(),
    legs: z.array(LegSchema).describe('walk, ride, walk for ok; one walk for walk_instead'),
    totals: z.object({ distanceMeters: z.int(), durationSeconds: z.int() }),
    warnings: z.array(z.enum(SelectionWarning)).describe('Pickup warning first'),
    snapshot: SnapshotMetaSchema,
  })
  .meta({ id: 'Trip' });
