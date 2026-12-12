import { AuthTypes, Connector, IpAddressTypes } from '@google-cloud/cloud-sql-connector';
import pg from 'pg';

export enum DatabaseAuth {
  Iam = 'iam',
  Password = 'password',
}

export type DatabaseSettings =
  | { auth: DatabaseAuth.Password; connectionString: string }
  | { auth: DatabaseAuth.Iam; instance: string; user: string; database: string };

export interface DatabasePool {
  pool: pg.Pool;
  close(): Promise<void>;
}

export enum TransactionMode {
  ReadWrite = 'BEGIN',
  ReadSnapshot = 'BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ',
}

export class TransactionError extends Error {
  override name = 'TransactionError';
}

export function loadDatabaseSettings(
  env: Record<string, string | undefined> = process.env,
): DatabaseSettings {
  const url = env.DATABASE_URL?.trim();
  const instance = env.DATABASE_INSTANCE?.trim();
  const user = env.DATABASE_USER?.trim();
  if (url && (instance || user)) {
    throw new Error('Set either DATABASE_URL or DATABASE_INSTANCE and DATABASE_USER, not both');
  }
  if (url) {
    if (env.K_SERVICE || env.CLOUD_RUN_JOB) {
      throw new Error('DATABASE_URL is not allowed on Cloud Run; use IAM database settings');
    }
    return { auth: DatabaseAuth.Password, connectionString: url };
  }
  if (!instance || !user) {
    throw new Error('Set DATABASE_URL or both DATABASE_INSTANCE and DATABASE_USER');
  }
  return {
    auth: DatabaseAuth.Iam,
    instance,
    user,
    database: env.DATABASE_NAME?.trim() || 'chidock',
  };
}

export async function createPool(
  settings: DatabaseSettings,
  options: { max: number },
): Promise<DatabasePool> {
  let connector: Connector | undefined;
  let connection: pg.PoolConfig;
  if (settings.auth === DatabaseAuth.Password) {
    connection = { connectionString: settings.connectionString };
  } else {
    connector = new Connector();
    try {
      connection = {
        ...(await connector.getOptions({
          instanceConnectionName: settings.instance,
          ipType: IpAddressTypes.PUBLIC,
          authType: AuthTypes.IAM,
        })),
        user: settings.user,
        database: settings.database,
      };
    } catch (error) {
      connector.close();
      throw error;
    }
  }
  const pool = new pg.Pool({ ...connection, max: options.max, connectionTimeoutMillis: 5_000 });
  // The pool already evicts failed idle clients.
  pool.on('error', () => undefined);
  return {
    pool,
    async close() {
      try {
        await pool.end();
      } finally {
        connector?.close();
      }
    },
  };
}

/**
 * Runs work in one transaction on a pooled connection, committing on success and rolling back on
 * failure. Connect, BEGIN, and COMMIT failures throw TransactionError; errors from work pass through.
 */
export async function withTransaction<T>(
  pool: pg.Pool,
  mode: TransactionMode,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await step('connect', () => pool.connect());
  try {
    await step('BEGIN', () => client.query(mode));
    const result = await work(client);
    await step('COMMIT', () => client.query('COMMIT'));
    client.release();
    return result;
  } catch (error) {
    await rollbackAndRelease(client);
    throw error;
  }
}

async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new TransactionError(`Database ${name} failed`, { cause: error });
  }
}

async function rollbackAndRelease(client: pg.PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
    client.release();
  } catch {
    // A connection that can't roll back may still be inside the transaction, so close it.
    client.release(true);
  }
}
