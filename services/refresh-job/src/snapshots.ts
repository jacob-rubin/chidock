import type { CompactStation, Snapshot } from '@chidock/shared';
import type pg from 'pg';

/** One changed station, named after the history columns. */
export interface HistoryRow {
  station_id: string;
  fetched_at: Date;
  bikes: number;
  ebikes: number;
  docks: number;
  is_renting: boolean;
  is_returning: boolean;
}

const toRecord = (station: CompactStation) => ({
  station_id: station.id,
  name: station.name,
  lon: station.lng,
  lat: station.lat,
  capacity: station.capacity,
  bikes: station.bikes,
  ebikes: station.ebikes,
  docks: station.docks,
  is_renting: station.renting,
  is_returning: station.returning,
  last_reported: new Date(station.lastReported * 1000).toISOString(),
});

// One statement, so it commits atomically, and every CTE reads the snapshots from before it ran.
// The change check ignores last_reported, which ticks forward on most runs even when nothing changed.
const WRITE_SNAPSHOT = `
  WITH incoming AS (
    SELECT r.*, $2::timestamptz AS fetched_at
    FROM jsonb_to_recordset($1::jsonb) AS r(
      station_id text, name text, lon double precision, lat double precision,
      capacity integer, bikes integer, ebikes integer, docks integer,
      is_renting boolean, is_returning boolean, last_reported timestamptz
    )
  ),
  changed AS (
    SELECT i.station_id, i.fetched_at, i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning
    FROM incoming i
    LEFT JOIN snapshots s USING (station_id)
    WHERE s.station_id IS NULL
      OR (i.fetched_at > s.fetched_at
        AND (i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning)
          IS DISTINCT FROM (s.bikes, s.ebikes, s.docks, s.is_renting, s.is_returning))
  ),
  upserted AS (
    INSERT INTO snapshots AS s (
      station_id, name, location, capacity, bikes, ebikes, docks,
      is_renting, is_returning, last_reported, fetched_at
    )
    SELECT station_id, name, ST_MakePoint(lon, lat)::geography, capacity,
      bikes, ebikes, docks, is_renting, is_returning, last_reported, fetched_at
    FROM incoming
    ON CONFLICT (station_id) DO UPDATE SET
      name = EXCLUDED.name, location = EXCLUDED.location, capacity = EXCLUDED.capacity,
      bikes = EXCLUDED.bikes, ebikes = EXCLUDED.ebikes, docks = EXCLUDED.docks,
      is_renting = EXCLUDED.is_renting, is_returning = EXCLUDED.is_returning,
      last_reported = EXCLUDED.last_reported, fetched_at = EXCLUDED.fetched_at
    WHERE s.fetched_at < EXCLUDED.fetched_at
  ),
  recorded AS (
    INSERT INTO history (station_id, fetched_at, bikes, ebikes, docks, is_renting, is_returning)
    SELECT * FROM changed
    ON CONFLICT DO NOTHING
  )
  SELECT * FROM changed
`;

/** Upserts every station, keeping the newer fetch; returns stations whose counts or flags changed. */
export async function writeSnapshot(pool: pg.Pool, snapshot: Snapshot): Promise<HistoryRow[]> {
  const result = await pool.query<HistoryRow>(WRITE_SNAPSHOT, [
    JSON.stringify(snapshot.stations.map(toRecord)),
    snapshot.fetchedAt.toISOString(),
  ]);
  return result.rows;
}
