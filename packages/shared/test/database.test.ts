import { describe, expect, it, vi } from 'vitest';

import { createTestDatabase } from '../src/testing/database.js';

const query = vi.hoisted(() => vi.fn());

vi.mock('pg', () => ({
  default: {
    Pool: class {
      query = query;
      async end() {}
    },
  },
}));

describe('createTestDatabase', () => {
  it('accepts a concurrent insert of the same PostgreSQL role', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('CREATE ROLE ')) {
        throw { code: '23505', constraint: 'pg_authid_rolname_index' };
      }
    });

    const database = await createTestDatabase();
    await database.drop();
  });

  it('propagates other unique violations during role creation', async () => {
    const cause = { code: '23505', constraint: 'other_index' };
    query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('CREATE ROLE ')) throw cause;
    });

    await expect(createTestDatabase()).rejects.toMatchObject({ cause });
  });
});
