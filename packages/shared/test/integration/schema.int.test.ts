import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDatabase, type TestDatabase } from '../../src/testing/database.js';

const DEVELOPER = 'jacob.rubin18@gmail.com';

let database: TestDatabase;
let admin: pg.Pool;
let api: pg.Pool;
let refresh: pg.Pool;

beforeAll(async () => {
  const server = new pg.Pool({
    connectionString:
      process.env.TEST_DATABASE_URL ?? 'postgres://postgres:dev@localhost:5432/postgres',
    max: 1,
  });
  try {
    await server.query(`CREATE ROLE "${DEVELOPER}" LOGIN`);
  } catch (error) {
    if ((error as { code?: string }).code !== '42710') throw error;
  } finally {
    await server.end();
  }
  database = await createTestDatabase();
  admin = new pg.Pool({ connectionString: database.adminUrl });
  api = new pg.Pool({ connectionString: database.apiUrl });
  refresh = new pg.Pool({ connectionString: database.refreshUrl });
});

afterAll(async () => {
  await Promise.all([api?.end(), refresh?.end(), admin?.end()]);
  await database?.drop();
});

async function applySchema() {
  const schema = await readFile(new URL('../../../../db/schema.sql', import.meta.url), 'utf8');
  await admin.query(
    schema
      .replaceAll(':"api_user"', '"chidock_api"')
      .replaceAll(':"refresh_user"', '"chidock_refresh"'),
  );
}

describe('schema and grants', () => {
  it('creates the geography GiST index', async () => {
    const result = await admin.query(
      "SELECT indexdef FROM pg_indexes WHERE tablename = 'snapshots' AND indexname = 'snapshots_location_idx'",
    );
    expect(result.rows[0]?.indexdef).toContain('USING gist (location)');
  });

  it('allows the API to read snapshots but not write them', async () => {
    await expect(api.query('SELECT * FROM snapshots')).resolves.toBeDefined();
    await expect(
      api.query(
        "INSERT INTO snapshots (station_id, name, location, capacity, bikes, ebikes, docks, is_renting, is_returning, fetched_at) VALUES ('x', 'x', ST_MakePoint(0, 0)::geography, 1, 1, 0, 1, true, true, now())",
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('prevents refresh deletes on snapshots', async () => {
    await expect(refresh.query('DELETE FROM snapshots')).rejects.toMatchObject({ code: '42501' });
  });

  it('grants the developer account full access to current and later tables', async () => {
    for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      const result = await admin.query('SELECT has_table_privilege($1, $2, $3) AS allowed', [
        DEVELOPER,
        'snapshots',
        privilege,
      ]);
      expect(result.rows[0]?.allowed).toBe(true);
    }
    await admin.query('CREATE TABLE developer_grant_check (id integer)');
    const later = await admin.query('SELECT has_table_privilege($1, $2, $3) AS allowed', [
      DEVELOPER,
      'developer_grant_check',
      'DELETE',
    ]);
    expect(later.rows[0]?.allowed).toBe(true);
  });

  it('can apply the schema repeatedly', async () => {
    await applySchema();
    const result = await admin.query(
      "SELECT count(*)::int AS count FROM pg_tables WHERE tablename = 'snapshots'",
    );
    expect(result.rows[0]?.count).toBe(1);
  });

  it('drops a leftover history table', async () => {
    await admin.query('CREATE TABLE IF NOT EXISTS history (station_id text)');
    await applySchema();
    const result = await admin.query("SELECT to_regclass('history') AS history");
    expect(result.rows[0]?.history).toBeNull();
  });
});
