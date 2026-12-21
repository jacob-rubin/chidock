import type { FastifyBaseLogger } from 'fastify';

import type { MapsProviderKind } from '../config.js';
import type { AppleRequestDiagnostics } from './apple/diagnostics.js';
import {
  MapsRequestOutcome,
  MapsUpstreamError,
  type AppleSearchMode,
  type MapsOperation,
} from './types.js';

export interface MapsRequestCounts extends Partial<AppleRequestDiagnostics> {
  searchMode?: AppleSearchMode;
  appleResultCount?: number;
  placeCount?: number;
  outsideChicagoCount?: number;
  countryCodes?: string[];
  responseKeys?: string[];
  retriedAfter401?: boolean;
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
  let error: MapsUpstreamError | undefined;
  try {
    const result = await call();
    outcome = MapsRequestOutcome.Ok;
    return result;
  } catch (caught) {
    if (caught instanceof MapsUpstreamError) error = caught;
    throw caught;
  } finally {
    const latencyMs = Math.round(performance.now() - started);
    log.info(
      {
        event: 'maps_request',
        provider,
        operation,
        outcome,
        latencyMs,
        ...(error?.reason ? { reason: error.reason } : {}),
        ...(error?.status !== undefined ? { status: error.status } : {}),
        ...definedFields(counts),
        ...definedFields(error?.diagnostics ?? {}),
      },
      'maps request',
    );
  }
}

function definedFields(fields: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}
