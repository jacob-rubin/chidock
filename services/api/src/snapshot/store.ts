import type { Snapshot } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import { ApiError, ErrorCode } from '../errors.js';

export interface SnapshotStore {
  getLatest(): Promise<Snapshot | null>;
}

const unavailable = () =>
  new ApiError(503, ErrorCode.SnapshotUnavailable, 'Station data is unavailable');

export async function requireSnapshot(
  store: SnapshotStore,
  log: FastifyBaseLogger,
): Promise<Snapshot> {
  let snapshot: Snapshot | null;
  try {
    snapshot = await store.getLatest();
  } catch (error) {
    const errorType = error instanceof Error ? error.name : typeof error;
    log.error({ event: 'snapshot_read_failed', errorType }, 'Snapshot read failed');
    throw unavailable();
  }
  if (snapshot === null) throw unavailable();
  return snapshot;
}
