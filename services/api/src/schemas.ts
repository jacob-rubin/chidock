import { z } from 'zod';

import { ERROR_CODES } from './errors.js';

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
  .object({ error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }) })
  .meta({ id: 'ErrorResponse' });

export function errorResponses<S extends number>(
  ...statuses: S[]
): Record<S, typeof ErrorResponseSchema> {
  return Object.fromEntries(statuses.map((s) => [s, ErrorResponseSchema])) as Record<
    S,
    typeof ErrorResponseSchema
  >;
}
