import type { DatabasePool } from '@chidock/shared/db';

import {
  PostgresStationRepository,
  StationRepositoryError,
  type StationRepository,
} from './repository.js';

/** Connects in the background so the server can listen first, and reconnects after a failure. */
export function createDeferredStationRepository(
  loadPool: () => Promise<DatabasePool>,
): StationRepository & { close(): Promise<void> } {
  let opening: Promise<DatabasePool> | null = null;
  let closed = false;

  const open = (): Promise<DatabasePool> => {
    if (closed) {
      return Promise.reject(new StationRepositoryError('Station database connection failed'));
    }
    opening ??= loadPool().then(
      (db) => {
        void db.pool.query('SELECT 1').catch(() => undefined);
        return db;
      },
      (error: unknown) => {
        opening = null;
        throw new StationRepositoryError('Station database connection failed', { cause: error });
      },
    );
    return opening;
  };

  const use = async <T>(work: (repository: StationRepository) => Promise<T>): Promise<T> =>
    work(new PostgresStationRepository((await open()).pool));

  void open().catch(() => undefined);

  return {
    read: (work) => use((repository) => repository.read(work)),
    nearby: (query) => use((repository) => repository.nearby(query)),
    byId: (id) => use((repository) => repository.byId(id)),
    async close() {
      closed = true;
      await opening?.then(
        (db) => db.close(),
        () => undefined,
      );
    },
  };
}
