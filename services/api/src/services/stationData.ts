import type { FastifyBaseLogger } from 'fastify';

import { ApiError, ErrorCode } from '../errors.js';
import {
  StationRepositoryError,
  type StationReader,
  type StationRepository,
} from '../stations/repository.js';

/** Runs `work` on one station snapshot; a database failure becomes 503 SNAPSHOT_UNAVAILABLE. */
export async function readStationData<T>(
  repository: StationRepository,
  log: FastifyBaseLogger,
  work: (reader: StationReader, fetchedAt: Date) => Promise<T>,
): Promise<T> {
  try {
    return await repository.read(work);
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
