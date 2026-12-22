import type { FastifyBaseLogger } from 'fastify';

import { ApiError, ErrorCode } from '../errors.js';
import {
  StationRepositoryError,
  type StationReader,
  type StationRepository,
} from '../stations/repository.js';

export async function runStationRead<T>(log: FastifyBaseLogger, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof StationRepositoryError)) throw error;
    log.error(
      {
        event: 'snapshot_read_failed',
        errorType: error.errorType,
        sqlState: error.sqlState,
      },
      'Station snapshot read failed',
    );
    throw new ApiError(503, ErrorCode.SnapshotUnavailable, 'Station snapshot unavailable');
  }
}

export async function readStationData<T>(
  repository: StationRepository,
  log: FastifyBaseLogger,
  work: (reader: StationReader, fetchedAt: Date) => Promise<T>,
): Promise<T> {
  return runStationRead(log, () => repository.read(work));
}
