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
const OBJECT_IN_USE = '55006';
const DROP_WAIT_MS = 5_000;
const DROP_RETRY_MS = 50;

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
    const { code, constraint } = error as pg.DatabaseError;
    if (code === '42710') return;
    // Concurrent CREATE ROLE calls can collide before PostgreSQL sees the existing role.
    if (code === '23505' && constraint === 'pg_authid_rolname_index') return;
    throw error;
  }
}

/**
 * pg's Pool.end() resolves before its sockets close, so a forced drop can kill a connection that
 * is still closing and surface an unhandled error. Wait for connections to leave first.
 */
async function dropDatabase(server: pg.Pool, database: string): Promise<void> {
  const deadline = Date.now() + DROP_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      await server.query(`DROP DATABASE IF EXISTS ${database}`);
      return;
    } catch (error) {
      if ((error as { code?: string }).code !== OBJECT_IN_USE) throw error;
      await new Promise((resolve) => setTimeout(resolve, DROP_RETRY_MS));
    }
  }
  await server.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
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
        await dropDatabase(server, database);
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
