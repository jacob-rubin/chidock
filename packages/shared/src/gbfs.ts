import { z } from 'zod';

const nonNegativeInt = z.int().nonnegative();

/** See docs/TECHNICAL_DECISIONS.md TD-21. */
export const SUPPORTED_GBFS_VERSION = '2.3';

/** The GBFS 2.3 spec says booleans, but Divvy's 2.3 feed still sends 0/1. Accept both. */
const gbfsFlag = z
  .union([z.literal(0), z.literal(1), z.boolean()])
  .transform((v) => v === 1 || v === true);

export const GbfsEnvelopeSchema = z.looseObject({
  last_updated: z.int(),
  ttl: z.int(),
  version: z.string(),
  data: z.looseObject({
    stations: z.array(z.unknown()),
  }),
});

export const StationInformationSchema = z.looseObject({
  station_id: z.string().min(1),
  name: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  capacity: nonNegativeInt,
  short_name: z.string().nullish(),
  address: z.string().nullish(),
  region_id: z.string().nullish(),
});

export const StationStatusSchema = z.looseObject({
  station_id: z.string().min(1),
  num_bikes_available: nonNegativeInt,
  num_ebikes_available: nonNegativeInt,
  num_docks_available: nonNegativeInt,
  last_reported: nonNegativeInt,
  is_renting: gbfsFlag,
  is_returning: gbfsFlag,
});

export type StationInformation = z.output<typeof StationInformationSchema>;
export type StationStatus = z.output<typeof StationStatusSchema>;

export interface GbfsFeed<T> {
  /** Unix seconds. */
  lastUpdated: number;
  stations: T[];
  invalidCount: number;
}

export class GbfsParseError extends Error {
  readonly reason = 'INVALID_SHAPE' as const;

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'GbfsParseError';
  }
}

function parseFeed<T>(feedName: string, json: unknown, stationSchema: z.ZodType<T>): GbfsFeed<T> {
  const envelope = GbfsEnvelopeSchema.safeParse(json);
  if (!envelope.success) {
    throw new GbfsParseError(`${feedName} feed has an invalid envelope`, { cause: envelope.error });
  }
  if (envelope.data.version !== SUPPORTED_GBFS_VERSION) {
    throw new GbfsParseError(
      `${feedName} feed has unsupported GBFS version ${envelope.data.version}; expected ${SUPPORTED_GBFS_VERSION}`,
    );
  }

  const stations: T[] = [];
  let invalidCount = 0;
  for (const raw of envelope.data.data.stations) {
    const station = stationSchema.safeParse(raw);
    if (station.success) {
      stations.push(station.data);
    } else {
      invalidCount += 1;
    }
  }
  return { lastUpdated: envelope.data.last_updated, stations, invalidCount };
}

export function parseStationInformation(json: unknown): GbfsFeed<StationInformation> {
  return parseFeed('station_information', json, StationInformationSchema);
}

export function parseStationStatus(json: unknown): GbfsFeed<StationStatus> {
  return parseFeed('station_status', json, StationStatusSchema);
}
