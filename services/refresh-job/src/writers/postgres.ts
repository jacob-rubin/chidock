import type { CompactStation, Snapshot } from '@chidock/shared';
import { TransactionMode, withTransaction, type DatabasePool } from '@chidock/shared/db';

import type { SnapshotWriter } from './types.js';

interface IncomingRow {
  station_id: string;
  name: string;
  lon: number;
  lat: number;
  capacity: number;
  bikes: number;
  ebikes: number;
  docks: number;
  is_renting: boolean;
  is_returning: boolean;
  last_reported: string;
}

const toIncomingRow = (station: CompactStation): IncomingRow => ({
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

export class PostgresSnapshotWriter implements SnapshotWriter {
  constructor(private readonly database: DatabasePool) {}

  async write(snapshot: Snapshot): Promise<void> {
    return withTransaction(this.database.pool, TransactionMode.ReadWrite, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('chidock_station_refresh'))");
      const result = await client.query<{ current: Date | null }>(
        'SELECT max(fetched_at) AS current FROM snapshots',
      );
      const current = result.rows[0]?.current;
      if (current && current >= snapshot.fetchedAt) return;
      await client.query(`
        CREATE TEMP TABLE incoming (
          station_id text PRIMARY KEY,
          name text NOT NULL,
          lon double precision NOT NULL,
          lat double precision NOT NULL,
          capacity integer NOT NULL,
          bikes integer NOT NULL,
          ebikes integer NOT NULL,
          docks integer NOT NULL,
          is_renting boolean NOT NULL,
          is_returning boolean NOT NULL,
          last_reported timestamptz,
          fetched_at timestamptz NOT NULL
        ) ON COMMIT DROP
      `);
      // Rows are matched by field name, so a missing field fails NOT NULL instead of shifting.
      await client.query(
        `INSERT INTO incoming (
          station_id, name, lon, lat, capacity, bikes, ebikes, docks,
          is_renting, is_returning, last_reported, fetched_at
        )
        SELECT r.*, $2::timestamptz FROM jsonb_to_recordset($1::jsonb) AS r(
          station_id text, name text, lon double precision, lat double precision,
          capacity integer, bikes integer, ebikes integer, docks integer,
          is_renting boolean, is_returning boolean, last_reported timestamptz
        )`,
        [JSON.stringify(snapshot.stations.map(toIncomingRow)), snapshot.fetchedAt.toISOString()],
      );
      await client.query(`
        INSERT INTO history (station_id, fetched_at, bikes, ebikes, docks, is_renting, is_returning)
        SELECT i.station_id, i.fetched_at, i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning
        FROM incoming i
        LEFT JOIN snapshots s USING (station_id)
        WHERE (s.station_id IS NULL OR i.fetched_at > s.fetched_at)
          AND (s.station_id IS NULL OR
            (i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning)
            IS DISTINCT FROM (s.bikes, s.ebikes, s.docks, s.is_renting, s.is_returning))
      `);
      await client.query(`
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
      `);
    });
  }

  close(): Promise<void> {
    return this.database.close();
  }
}
