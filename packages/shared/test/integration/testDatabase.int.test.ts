import pg from 'pg';
import { describe, expect, it } from 'vitest';

import { createTestDatabase } from '../../src/testing/database.js';

describe('createTestDatabase', () => {
  it('waits for closing connections instead of terminating them', async () => {
    const database = await createTestDatabase();
    const client = new pg.Client({ connectionString: database.adminUrl });
    const errors: unknown[] = [];
    client.on('error', (error) => errors.push(error));
    await client.connect();
    const closing = new Promise((resolve) => setTimeout(resolve, 200)).then(() => client.end());

    await database.drop();
    await closing;

    expect(errors).toEqual([]);
    const server = new pg.Client({
      connectionString: database.adminUrl.replace(/\/[^/]+$/, '/postgres'),
    });
    await server.connect();
    const name = new URL(database.adminUrl).pathname.slice(1);
    const result = await server.query(
      'SELECT count(*)::int AS count FROM pg_database WHERE datname = $1',
      [name],
    );
    await server.end();
    expect(result.rows[0]?.count).toBe(0);
  });
});
