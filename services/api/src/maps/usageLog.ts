import type { FastifyBaseLogger } from 'fastify';

import type { MapsProviderKind } from '../config.js';
import { MapsRequestOutcome, type MapsOperation } from './types.js';

/** Counts maps calls against the Apple Maps quota; never logs the query or coordinates. */
export async function logMapsRequest<T>(
  log: FastifyBaseLogger,
  provider: MapsProviderKind,
  operation: MapsOperation,
  call: () => Promise<T>,
): Promise<T> {
  const started = performance.now();
  let outcome = MapsRequestOutcome.Error;
  try {
    const result = await call();
    outcome = MapsRequestOutcome.Ok;
    return result;
  } finally {
    const latencyMs = Math.round(performance.now() - started);
    log.info({ event: 'maps_request', provider, operation, outcome, latencyMs }, 'maps request');
  }
}
