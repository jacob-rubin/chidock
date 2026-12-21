import type { FastifyBaseLogger } from 'fastify';

import type { MapsProviderKind } from '../config.js';
import {
  MapsRequestOutcome,
  MapsUpstreamError,
  type AppleSearchMode,
  type MapsOperation,
} from './types.js';

export interface MapsRequestCounts {
  searchMode?: AppleSearchMode;
  appleResultCount?: number;
  placeCount?: number;
}

/** Counts maps calls against the Apple Maps quota; never logs the query or coordinates. */
export async function logMapsRequest<T>(
  log: FastifyBaseLogger,
  provider: MapsProviderKind,
  operation: MapsOperation,
  call: () => Promise<T>,
  counts: MapsRequestCounts = {},
): Promise<T> {
  const started = performance.now();
  let outcome = MapsRequestOutcome.Error;
  let reason: MapsUpstreamError['reason'];
  let status: MapsUpstreamError['status'];
  try {
    const result = await call();
    outcome = MapsRequestOutcome.Ok;
    return result;
  } catch (error) {
    if (error instanceof MapsUpstreamError) {
      reason = error.reason;
      status = error.status;
    }
    throw error;
  } finally {
    const latencyMs = Math.round(performance.now() - started);
    log.info(
      {
        event: 'maps_request',
        provider,
        operation,
        outcome,
        latencyMs,
        ...(reason ? { reason } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(counts.searchMode ? { searchMode: counts.searchMode } : {}),
        ...(counts.appleResultCount !== undefined
          ? { appleResultCount: counts.appleResultCount }
          : {}),
        ...(counts.placeCount !== undefined ? { placeCount: counts.placeCount } : {}),
      },
      'maps request',
    );
  }
}
