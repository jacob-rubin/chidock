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
import {
  TransactionError,
  TransactionMode,
  withTransaction,
  type DatabasePool,
} from '@chidock/shared/db';
import type pg from 'pg';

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
  selectionCandidates(query: SelectionQuery): Promise<SelectionCandidates>;
  inServiceArea(point: LatLng): Promise<boolean>;
}

export interface StationRepository {
  read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T>;
  nearby(query: NearbyQuery): Promise<{ stations: NearbyStation[]; fetchedAt: Date }>;
  byId(id: string): Promise<{ station: CompactStation | null; fetchedAt: Date }>;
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

const STATION_FIELDS = `
  station_id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng,
  capacity, bikes, ebikes, docks, is_renting, is_returning, last_reported
`;

const STATION_COLUMNS = `
  ${STATION_FIELDS}, ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters
`;

const MODE_COLUMNS = {
  [StationMode.Pickup]: { open: 'is_renting', count: 'bikes' },
  [StationMode.Dropoff]: { open: 'is_returning', count: 'docks' },
} as const;

async function runQuery<Row extends pg.QueryResultRow>(
  client: Pick<pg.PoolClient, 'query'>,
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

/** Selects usable stations by distance; nearbyValues fills $1 to $5. */
const nearbySql = (mode: StationMode, fetchedAt: string) => `
  SELECT ${STATION_COLUMNS} FROM snapshots
  WHERE fetched_at = ${fetchedAt}
    AND ${MODE_COLUMNS[mode].open} AND ${MODE_COLUMNS[mode].count} >= $3
    AND last_reported >= $4
  ORDER BY meters, station_id COLLATE "C"
  LIMIT $5
`;

const nearbyValues = ({ point, min, now, limit }: NearbyQuery): unknown[] => [
  point.lng,
  point.lat,
  min,
  reportCutoff(now),
  limit,
];

/** A row joined to the latest fetch time; station_id is null when no station matched. */
type LatestRow<Row extends StationRow> = { fetched_at: Date | null } & (Row | { station_id: null });

function requireFetchedAt(row: { fetched_at: Date | null } | undefined): Date {
  const fetchedAt = row?.fetched_at;
  if (!fetchedAt) throw new StationRepositoryError('No current station snapshot');
  return fetchedAt;
}

export class PostgresStationRepository implements StationRepository {
  constructor(private readonly pool: pg.Pool) {}

  async nearby(query: NearbyQuery): Promise<{ stations: NearbyStation[]; fetchedAt: Date }> {
    const { rows } = await runQuery<LatestRow<NearbyRow>>(
      this.pool,
      `WITH latest AS (
         SELECT max(fetched_at) AS current FROM snapshots
       ),
       matched AS (${nearbySql(query.mode, '(SELECT current FROM latest)')})
       SELECT latest.current AS fetched_at, matched.*
       FROM latest
       LEFT JOIN matched ON true
       ORDER BY matched.meters, matched.station_id COLLATE "C"`,
      nearbyValues(query),
    );
    return {
      fetchedAt: requireFetchedAt(rows[0]),
      stations: rows.flatMap((row) => (row.station_id === null ? [] : [toNearby(row)])),
    };
  }

  async byId(id: string): Promise<{ station: CompactStation | null; fetchedAt: Date }> {
    const { rows } = await runQuery<LatestRow<StationRow>>(
      this.pool,
      `WITH latest AS (
         SELECT max(fetched_at) AS current FROM snapshots
       )
       SELECT latest.current AS fetched_at, ${STATION_FIELDS}
       FROM latest
       LEFT JOIN snapshots ON station_id = $1 AND snapshots.fetched_at = latest.current`,
      [id],
    );
    const row = rows[0];
    return {
      fetchedAt: requireFetchedAt(row),
      station: row && row.station_id !== null ? toStation(row) : null,
    };
  }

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
    return {
      async selectionCandidates(query) {
        const nearest = await runQuery<NearbyRow>(client, nearbySql(query.mode, '$6'), [
          ...nearbyValues({ ...query, limit: 1 }),
          fetchedAt,
        ]);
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
        const near = nearest.rows[0];
        const low = fallback.rows[0];
        return {
          nearest: near ? toNearby(near) : null,
          lowAvailability: low ? toNearby(low) : null,
        };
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
    };
  }
}

/** Connects in the background so the server can listen first, and reconnects after a failure. */
export function createDeferredStationRepository(
  loadPool: () => Promise<DatabasePool>,
): StationRepository & { close(): Promise<void> } {
  let opening: Promise<DatabasePool> | null = null;
  let closed = false;

  const open = (): Promise<DatabasePool> => {
    if (closed) {
      return Promise.reject(new StationRepositoryError('Station database connection failed'));
    }
    opening ??= loadPool().then(
      (db) => {
        void db.pool.query('SELECT 1').catch(() => undefined);
        return db;
      },
      (error: unknown) => {
        opening = null;
        throw new StationRepositoryError('Station database connection failed', { cause: error });
      },
    );
    return opening;
  };

  const use = async <T>(work: (repository: StationRepository) => Promise<T>): Promise<T> =>
    work(new PostgresStationRepository((await open()).pool));

  void open().catch(() => undefined);

  return {
    read: (work) => use((repository) => repository.read(work)),
    nearby: (query) => use((repository) => repository.nearby(query)),
    byId: (id) => use((repository) => repository.byId(id)),
    async close() {
      closed = true;
      await opening?.then(
        (db) => db.close(),
        () => undefined,
      );
    },
  };
}
