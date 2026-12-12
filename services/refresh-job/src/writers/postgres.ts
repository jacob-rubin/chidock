import type { Snapshot } from '@chidock/shared';
import { TransactionMode, withTransaction, type DatabasePool } from '@chidock/shared/db';

import type { SnapshotWriter } from './types.js';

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
      await client.query(
        `INSERT INTO incoming (
          station_id, name, lon, lat, capacity, bikes, ebikes, docks,
          is_renting, is_returning, last_reported, fetched_at
        )
        SELECT * FROM unnest(
          $1::text[], $2::text[], $3::double precision[], $4::double precision[],
          $5::integer[], $6::integer[], $7::integer[], $8::integer[],
          $9::boolean[], $10::boolean[], $11::timestamptz[], $12::timestamptz[]
        )`,
        [
          snapshot.stations.map((s) => s.id),
          snapshot.stations.map((s) => s.name),
          snapshot.stations.map((s) => s.lng),
          snapshot.stations.map((s) => s.lat),
          snapshot.stations.map((s) => s.capacity),
          snapshot.stations.map((s) => s.bikes),
          snapshot.stations.map((s) => s.ebikes),
          snapshot.stations.map((s) => s.docks),
          snapshot.stations.map((s) => s.renting),
          snapshot.stations.map((s) => s.returning),
          snapshot.stations.map((s) => new Date(s.lastReported * 1000).toISOString()),
          snapshot.stations.map(() => snapshot.fetchedAt.toISOString()),
        ],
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
