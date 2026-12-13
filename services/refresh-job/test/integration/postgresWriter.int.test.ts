import pg from 'pg';
import { makeSnapshot, makeStation } from '@chidock/shared/testing';
import { createTestDatabase, type TestDatabase } from '@chidock/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PostgresSnapshotWriter } from '../../src/writers/postgres.js';

let database: TestDatabase;
let admin: pg.Pool;
let writer: PostgresSnapshotWriter;
const fetchedAt = new Date('2026-12-10T12:00:00Z');
const later = new Date('2026-12-10T12:01:00Z');
const station = () => makeStation({ id: 'station-a', name: 'A', bikes: 4, docks: 7 });

const counts = async (table: string): Promise<number> =>
  (await admin.query(`SELECT count(*)::int AS count FROM ${table}`)).rows[0].count;

beforeAll(async () => {
  database = await createTestDatabase();
  admin = new pg.Pool({ connectionString: database.adminUrl });
  const pool = new pg.Pool({ connectionString: database.refreshUrl, max: 1 });
  writer = new PostgresSnapshotWriter({ pool, close: () => pool.end() });
});

afterAll(async () => {
  await Promise.all([writer?.close(), admin?.end()]);
  await database?.drop();
});

describe('PostgresSnapshotWriter', () => {
  it('writes a baseline and appends history only for tracked changes', async () => {
    await expect(writer.write(makeSnapshot([station()], fetchedAt))).resolves.toBe('written');
    expect(await counts('snapshots')).toBe(1);
    expect(await counts('history')).toBe(1);

    await writer.write(makeSnapshot([station()], later));
    expect(await counts('history')).toBe(1);
    await writer.write(
      makeSnapshot([{ ...station(), bikes: 5 }], new Date(later.getTime() + 1000)),
    );
    expect(await counts('history')).toBe(2);
  });

  it('updates metadata without adding history and ignores older fetches', async () => {
    const newest = new Date('2026-12-10T12:03:00Z');
    await writer.write(
      makeSnapshot(
        [{ ...station(), bikes: 5, name: 'Renamed', capacity: 30, lat: 42, lastReported: 1 }],
        newest,
      ),
    );
    expect(await counts('history')).toBe(2);
    const before = await admin.query('SELECT * FROM snapshots WHERE station_id = $1', [
      'station-a',
    ]);
    await expect(
      writer.write(makeSnapshot([{ ...station(), bikes: 99 }], fetchedAt)),
    ).resolves.toBe('skipped');
    const after = await admin.query('SELECT * FROM snapshots WHERE station_id = $1', ['station-a']);
    expect(after.rows[0]).toEqual(before.rows[0]);
    expect(after.rows[0].name).toBe('Renamed');
    expect(after.rows[0].capacity).toBe(30);
    expect(await counts('history')).toBe(2);
  });

  it('rolls back both tables when a statement fails', async () => {
    await admin.query(`
      CREATE FUNCTION reject_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'injected failure'; END;
      $$
    `);
    await admin.query(
      'CREATE TRIGGER reject_snapshot BEFORE INSERT ON snapshots FOR EACH ROW EXECUTE FUNCTION reject_snapshot()',
    );
    const beforeSnapshots = await admin.query('SELECT * FROM snapshots ORDER BY station_id');
    const beforeHistory = await admin.query(
      'SELECT * FROM history ORDER BY station_id, fetched_at',
    );
    await expect(
      writer.write(makeSnapshot([{ ...station(), bikes: 8 }], new Date('2026-12-10T12:04:00Z'))),
    ).rejects.toThrow('injected failure');
    expect((await admin.query('SELECT * FROM snapshots ORDER BY station_id')).rows).toEqual(
      beforeSnapshots.rows,
    );
    expect(
      (await admin.query('SELECT * FROM history ORDER BY station_id, fetched_at')).rows,
    ).toEqual(beforeHistory.rows);
    await admin.query('DROP TRIGGER reject_snapshot ON snapshots');
  });

  it('keeps a station that leaves the feed at its older fetch time', async () => {
    await writer.write(makeSnapshot([], new Date('2026-12-10T12:05:00Z')));
    const result = await admin.query('SELECT fetched_at FROM snapshots WHERE station_id = $1', [
      'station-a',
    ]);
    expect(result.rows[0].fetched_at).toEqual(new Date('2026-12-10T12:03:00Z'));
  });

  it('serializes simultaneous writes so unchanged stations add just one history row', async () => {
    await admin.query(`
      CREATE FUNCTION delay_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.3); RETURN NEW; END;
      $$;
      CREATE TRIGGER delay_history BEFORE INSERT ON history
      FOR EACH ROW EXECUTE FUNCTION delay_history();
    `);
    const otherPool = new pg.Pool({ connectionString: database.refreshUrl });
    const otherWriter = new PostgresSnapshotWriter({
      pool: otherPool,
      close: () => otherPool.end(),
    });
    const next = makeSnapshot(
      [makeStation({ id: 'concurrent' })],
      new Date('2026-12-10T12:06:00Z'),
    );
    try {
      const results = await Promise.allSettled([writer.write(next), otherWriter.write(next)]);
      expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
      expect(
        results.map((result) => (result.status === 'fulfilled' ? result.value : null)).sort(),
      ).toEqual(['skipped', 'written']);
      expect(
        (
          await admin.query(
            "SELECT count(*)::int AS total FROM history WHERE station_id = 'concurrent'",
          )
        ).rows[0].total,
      ).toBe(1);
    } finally {
      await otherWriter.close();
      await admin.query('DROP TRIGGER delay_history ON history');
    }
  });

  it('stores every station field in its own column', async () => {
    const written = new Date('2026-12-10T12:07:00Z');
    await writer.write(
      makeSnapshot(
        [
          makeStation({
            id: 'columns',
            name: 'Columns',
            lat: 41.9,
            lng: -87.65,
            capacity: 21,
            bikes: 7,
            ebikes: 3,
            docks: 11,
            renting: true,
            returning: false,
            lastReported: 1_765_368_000,
          }),
        ],
        written,
      ),
    );
    const snapshot = await admin.query(
      `SELECT station_id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng,
         capacity, bikes, ebikes, docks, is_renting, is_returning, last_reported, fetched_at
       FROM snapshots WHERE station_id = 'columns'`,
    );
    expect(snapshot.rows).toEqual([
      {
        station_id: 'columns',
        name: 'Columns',
        lat: 41.9,
        lng: -87.65,
        capacity: 21,
        bikes: 7,
        ebikes: 3,
        docks: 11,
        is_renting: true,
        is_returning: false,
        last_reported: new Date(1_765_368_000 * 1000),
        fetched_at: written,
      },
    ]);
    const history = await admin.query("SELECT * FROM history WHERE station_id = 'columns'");
    expect(history.rows).toEqual([
      {
        station_id: 'columns',
        fetched_at: written,
        bikes: 7,
        ebikes: 3,
        docks: 11,
        is_renting: true,
        is_returning: false,
      },
    ]);
  });
});
