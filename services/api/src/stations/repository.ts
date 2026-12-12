import {
  FRESHNESS_SECONDS,
  NEAR_RADIUS_METERS,
  SERVICE_AREA_RADIUS_METERS,
  StationMode,
  type CompactStation,
  type LatLng,
  type NearbyStation,
  type SelectionCandidates,
} from '@chidock/shared';
import { TransactionError, TransactionMode, withTransaction } from '@chidock/shared/db';
import type { FastifyBaseLogger } from 'fastify';
import type pg from 'pg';

import { ApiError, ErrorCode } from '../errors.js';

export interface SelectionQuery {
  point: LatLng;
  mode: StationMode;
  min: number;
  now: Date;
}

export interface NearbyQuery extends SelectionQuery {
  limit: number;
}

export interface StationReader {
  nearby(query: NearbyQuery): Promise<NearbyStation[]>;
  selectionCandidates(query: SelectionQuery): Promise<SelectionCandidates>;
  inServiceArea(point: LatLng): Promise<boolean>;
  byId(id: string): Promise<CompactStation | null>;
}

export interface StationRepository {
  read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T>;
}

export class StationRepositoryError extends Error {
  override name = 'StationRepositoryError';
  readonly errorType: string;
  readonly sqlState: string | undefined;

  constructor(message: string, options: ErrorOptions = {}) {
    super(message, options);
    const cause = options.cause as { name?: string; code?: string } | undefined;
    this.errorType = cause?.name ?? 'StationRepositoryError';
    this.sqlState = cause?.code;
  }
}

interface StationRow {
  station_id: string;
  name: string;
  lat: number;
  lng: number;
  capacity: number;
  bikes: number;
  ebikes: number;
  docks: number;
  is_renting: boolean;
  is_returning: boolean;
  last_reported: Date | null;
}

const STATION_COLUMNS = `
  station_id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng,
  capacity, bikes, ebikes, docks, is_renting, is_returning, last_reported,
  ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters
`;

const MODE_COLUMNS = {
  [StationMode.Pickup]: { open: 'is_renting', count: 'bikes' },
  [StationMode.Dropoff]: { open: 'is_returning', count: 'docks' },
} as const;

async function runQuery<Row extends pg.QueryResultRow>(
  client: pg.PoolClient,
  text: string,
  values: unknown[] = [],
): Promise<pg.QueryResult<Row>> {
  try {
    return await client.query<Row>(text, values);
  } catch (error) {
    throw new StationRepositoryError('Station database query failed', { cause: error });
  }
}

function toStation(row: StationRow): CompactStation {
  return {
    id: row.station_id,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    capacity: row.capacity,
    bikes: row.bikes,
    ebikes: row.ebikes,
    docks: row.docks,
    renting: row.is_renting,
    returning: row.is_returning,
    lastReported: row.last_reported ? Math.floor(row.last_reported.getTime() / 1000) : 0,
  };
}

interface NearbyRow extends StationRow {
  meters: number;
}

const toNearby = (row: NearbyRow): NearbyStation => ({
  station: toStation(row),
  distanceMeters: row.meters,
});

const reportCutoff = (now: Date) =>
  new Date((Math.floor(now.getTime() / 1000) - FRESHNESS_SECONDS) * 1000);

export class PostgresStationRepository implements StationRepository {
  constructor(private readonly pool: pg.Pool) {}

  async read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T> {
    try {
      return await withTransaction(this.pool, TransactionMode.ReadSnapshot, async (client) => {
        const current = await runQuery<{ current: Date | null }>(
          client,
          'SELECT max(fetched_at) AS current FROM snapshots',
        );
        const fetchedAt = current.rows[0]?.current;
        if (!fetchedAt) throw new StationRepositoryError('No current station snapshot');
        return work(this.reader(client, fetchedAt), fetchedAt);
      });
    } catch (error) {
      if (!(error instanceof TransactionError)) throw error;
      throw new StationRepositoryError('Station database transaction failed', {
        cause: error.cause,
      });
    }
  }

  private reader(client: pg.PoolClient, fetchedAt: Date): StationReader {
    const nearbyRows = async (query: SelectionQuery, limit: number): Promise<NearbyStation[]> => {
      const columns = MODE_COLUMNS[query.mode];
      const result = await runQuery<NearbyRow>(
        client,
        `SELECT ${STATION_COLUMNS} FROM snapshots
         WHERE fetched_at = $3 AND ${columns.open} AND ${columns.count} >= $4
           AND last_reported >= $5
         ORDER BY meters, station_id COLLATE "C"
         LIMIT $6`,
        [query.point.lng, query.point.lat, fetchedAt, query.min, reportCutoff(query.now), limit],
      );
      return result.rows.map(toNearby);
    };

    return {
      nearby: (query) => nearbyRows(query, query.limit),
      async selectionCandidates(query) {
        const nearest = (await nearbyRows(query, 1))[0] ?? null;
        if (nearest && nearest.distanceMeters <= NEAR_RADIUS_METERS) {
          return { nearest, lowAvailability: null };
        }
        const columns = MODE_COLUMNS[query.mode];
        const fallback = await runQuery<NearbyRow>(
          client,
          `SELECT ${STATION_COLUMNS} FROM snapshots
           WHERE fetched_at = $3 AND ${columns.open} AND ${columns.count} >= 1
             AND last_reported >= $4
             AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, $5)
           ORDER BY ${columns.count} DESC, meters, station_id COLLATE "C"
           LIMIT 1`,
          [
            query.point.lng,
            query.point.lat,
            fetchedAt,
            reportCutoff(query.now),
            NEAR_RADIUS_METERS,
          ],
        );
        const low = fallback.rows[0];
        return { nearest, lowAvailability: low ? toNearby(low) : null };
      },
      async inServiceArea(point) {
        const result = await runQuery<{ present: boolean }>(
          client,
          `SELECT EXISTS (
             SELECT 1 FROM snapshots WHERE fetched_at = $3
               AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, $4)
           ) AS present`,
          [point.lng, point.lat, fetchedAt, SERVICE_AREA_RADIUS_METERS],
        );
        return result.rows[0]?.present ?? false;
      },
      async byId(id) {
        const result = await runQuery<StationRow>(
          client,
          `SELECT station_id, name, ST_Y(location::geometry) AS lat,
             ST_X(location::geometry) AS lng, capacity, bikes, ebikes, docks,
             is_renting, is_returning, last_reported
           FROM snapshots WHERE station_id = $1 AND fetched_at = $2`,
          [id, fetchedAt],
        );
        return result.rows[0] ? toStation(result.rows[0]) : null;
      },
    };
  }
}

export async function readStationData<T>(
  repository: StationRepository,
  log: FastifyBaseLogger,
  work: (reader: StationReader, fetchedAt: Date) => Promise<T>,
): Promise<T> {
  try {
    return await repository.read(work);
  } catch (error) {
    if (!(error instanceof StationRepositoryError)) throw error;
    log.error(
      {
        event: 'snapshot_read_failed',
        errorType: error.errorType,
        sqlState: error.sqlState,
      },
      'Station snapshot read failed',
    );
    throw new ApiError(503, ErrorCode.SnapshotUnavailable, 'Station snapshot unavailable');
  }
}
