import { makeSnapshot, makeStation } from '@chidock/shared/testing';
import { createTestDatabase, type TestDatabase } from '@chidock/shared/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { writeSnapshot } from '../../src/snapshots.js';

let database: TestDatabase;
let admin: pg.Pool;
let pool: pg.Pool;
const at = (minute: number) => new Date(`2026-12-10T12:0${minute}:00Z`);
const stationA = () => makeStation({ id: 'station-a', name: 'A', bikes: 4, ebikes: 0, docks: 7 });
const stationB = () => makeStation({ id: 'station-b', name: 'B', bikes: 2, docks: 9 });

const rows = async (table: string, id = 'station-a') =>
  (await admin.query(`SELECT * FROM ${table} WHERE station_id = $1 ORDER BY fetched_at`, [id]))
    .rows;
const count = async (table: string): Promise<number> =>
  (await admin.query(`SELECT count(*)::int AS count FROM ${table}`)).rows[0].count;

beforeAll(async () => {
  database = await createTestDatabase();
  admin = new pg.Pool({ connectionString: database.adminUrl });
  pool = new pg.Pool({ connectionString: database.refreshUrl, max: 1 });
});

afterAll(async () => {
  await Promise.all([pool?.end(), admin?.end()]);
  await database?.drop();
});

describe('writeSnapshot', () => {
  it('returns every station on the first write and records each in history', async () => {
    const changed = await writeSnapshot(pool, makeSnapshot([stationA(), stationB()], at(0)));
    expect(changed.map((row) => row.station_id).sort()).toEqual(['station-a', 'station-b']);
    expect(changed.find((row) => row.station_id === 'station-a')).toEqual({
      station_id: 'station-a',
      fetched_at: at(0),
      bikes: 4,
      ebikes: 0,
      docks: 7,
      is_renting: true,
      is_returning: true,
    });
    expect(await count('snapshots')).toBe(2);
    expect(await count('history')).toBe(2);
  });

  it('returns nothing when counts and flags are unchanged at a later fetch', async () => {
    expect(await writeSnapshot(pool, makeSnapshot([stationA(), stationB()], at(1)))).toEqual([]);
    expect((await rows('snapshots'))[0].fetched_at).toEqual(at(1));
    expect(await count('history')).toBe(2);
  });

  it('returns only the station whose count changed', async () => {
    const changed = await writeSnapshot(
      pool,
      makeSnapshot([{ ...stationA(), bikes: 5 }, stationB()], at(2)),
    );
    expect(changed).toEqual([expect.objectContaining({ station_id: 'station-a', bikes: 5 })]);
    expect(await count('history')).toBe(3);
  });

  it('updates name and capacity without reporting a change', async () => {
    const renamed = { ...stationA(), bikes: 5, name: 'Renamed', capacity: 30, lastReported: 1 };
    expect(await writeSnapshot(pool, makeSnapshot([renamed, stationB()], at(3)))).toEqual([]);
    const [snapshot] = await rows('snapshots');
    expect(snapshot.name).toBe('Renamed');
    expect(snapshot.capacity).toBe(30);
    expect(await count('history')).toBe(3);
  });

  it('ignores an older fetch', async () => {
    const before = await rows('snapshots');
    expect(await writeSnapshot(pool, makeSnapshot([{ ...stationA(), bikes: 99 }], at(0)))).toEqual(
      [],
    );
    expect(await rows('snapshots')).toEqual(before);
    expect(await count('history')).toBe(3);
  });

  it('keeps a station that leaves the feed at its older fetch time', async () => {
    await writeSnapshot(pool, makeSnapshot([stationB()], at(4)));
    expect((await rows('snapshots'))[0].fetched_at).toEqual(at(3));
  });

  it('rolls back both tables when the statement fails', async () => {
    await admin.query(`
      CREATE FUNCTION reject_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'injected failure'; END;
      $$
    `);
    await admin.query(
      'CREATE TRIGGER reject_snapshot BEFORE UPDATE ON snapshots FOR EACH ROW EXECUTE FUNCTION reject_snapshot()',
    );
    const before = { snapshots: await rows('snapshots'), history: await rows('history') };
    try {
      await expect(
        writeSnapshot(pool, makeSnapshot([{ ...stationA(), bikes: 8 }], at(5))),
      ).rejects.toThrow('injected failure');
      expect({ snapshots: await rows('snapshots'), history: await rows('history') }).toEqual(
        before,
      );
    } finally {
      await admin.query('DROP TRIGGER reject_snapshot ON snapshots');
    }
  });

  it('lets two simultaneous identical writes succeed with one history row', async () => {
    await admin.query(`
      CREATE FUNCTION delay_history() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.3); RETURN NEW; END;
      $$;
      CREATE TRIGGER delay_history BEFORE INSERT ON history
      FOR EACH ROW EXECUTE FUNCTION delay_history();
    `);
    const other = new pg.Pool({ connectionString: database.refreshUrl, max: 1 });
    const next = makeSnapshot([makeStation({ id: 'concurrent' })], at(6));
    try {
      const results = await Promise.allSettled([
        writeSnapshot(pool, next),
        writeSnapshot(other, next),
      ]);
      expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
      expect(await rows('history', 'concurrent')).toHaveLength(1);
    } finally {
      await other.end();
      await admin.query('DROP TRIGGER delay_history ON history');
    }
  });

  it('stores every station field in its own column', async () => {
    const station = makeStation({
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
    });
    await writeSnapshot(pool, makeSnapshot([station], at(7)));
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
        fetched_at: at(7),
      },
    ]);
    expect(await rows('history', 'columns')).toEqual([
      {
        station_id: 'columns',
        fetched_at: at(7),
        bikes: 7,
        ebikes: 3,
        docks: 11,
        is_renting: true,
        is_returning: false,
      },
    ]);
  });
});
