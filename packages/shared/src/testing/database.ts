import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import pg from 'pg';

export interface TestDatabase {
  adminUrl: string;
  apiUrl: string;
  refreshUrl: string;
  drop(): Promise<void>;
}

const API_ROLE = 'chidock_api';
const REFRESH_ROLE = 'chidock_refresh';

function databaseUrl(base: URL, database: string, user?: string): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  if (user) {
    url.username = user;
    url.password = 'dev';
  }
  return url.toString();
}

async function createRole(pool: pg.Pool, role: string): Promise<void> {
  try {
    await pool.query(`CREATE ROLE ${role} LOGIN PASSWORD 'dev'`);
  } catch (error) {
    if ((error as { code?: string }).code !== '42710') throw error;
  }
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const serverUrl = new URL(
    process.env.TEST_DATABASE_URL ?? 'postgres://postgres:dev@localhost:5432/postgres',
  );
  const database = `chidock_test_${randomUUID().replaceAll('-', '')}`;
  const server = new pg.Pool({ connectionString: serverUrl.toString(), max: 1 });
  let admin: pg.Pool | undefined;
  try {
    await server.query('SELECT 1');
    await createRole(server, API_ROLE);
    await createRole(server, REFRESH_ROLE);
    await server.query(`CREATE DATABASE ${database}`);
    const adminUrl = databaseUrl(serverUrl, database);
    admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
    const schema = await readFile(new URL('../../../../db/schema.sql', import.meta.url), 'utf8');
    const executable = schema
      .replaceAll(':"api_user"', `"${API_ROLE}"`)
      .replaceAll(':"refresh_user"', `"${REFRESH_ROLE}"`);
    await admin.query(executable);
    return {
      adminUrl,
      apiUrl: databaseUrl(serverUrl, database, API_ROLE),
      refreshUrl: databaseUrl(serverUrl, database, REFRESH_ROLE),
      async drop() {
        await admin?.end();
        await server.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
        await server.end();
      },
    };
  } catch (error) {
    await admin?.end();
    await server.end();
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not create a PostGIS test database. Start Docker and run pnpm db:up. ${message}`,
      { cause: error },
    );
  }
}
