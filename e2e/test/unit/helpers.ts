import type { ApiResponse } from '../../src/http.js';

/** Values that must never reach e2e output: a coordinate, a search value, a full URL, and a token. */
export const LEAK_SENTINELS = [
  '41.8781',
  'navy',
  'https://chidock-api.example.run.app/v1/trip?from=41.8781,-87.6298',
  'TOKEN-SENTINEL-1234',
] as const;

export const LEAKY_TEXT = LEAK_SENTINELS.join(' ');

export function expectNoLeaks(text: string): void {
  for (const sentinel of LEAK_SENTINELS) {
    if (text.includes(sentinel)) throw new Error('output contains a leak sentinel');
  }
}

export async function caught(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected the promise to reject');
}

export function caughtSync(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected the call to throw');
}

export const FETCHED_AT = '2026-11-07T18:00:00.000Z';

export function station(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 's1',
    name: 'State St & Randolph St',
    lat: 41.8847,
    lng: -87.6278,
    capacity: 15,
    bikes: 6,
    ebikes: 2,
    docks: 9,
    renting: true,
    returning: true,
    lastReportedAt: '2026-11-07T17:59:00.000Z',
    distanceMeters: 120,
    meetsThreshold: true,
    ...overrides,
  };
}

export function snapshotMeta(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { fetchedAt: FETCHED_AT, ageSeconds: 30, stale: false, ...overrides };
}

export function nearbyBody(
  stations: Record<string, unknown>[] = [station(), station({ id: 's2', distanceMeters: 300 })],
  meta: Record<string, unknown> = {},
): Record<string, unknown> {
  return { stations, snapshot: snapshotMeta(meta) };
}

export function stationBody(
  overrides: Record<string, unknown> = {},
  meta: Record<string, unknown> = {},
): Record<string, unknown> {
  const { distanceMeters: _d, meetsThreshold: _m, ...rest } = station(overrides);
  return { station: rest, snapshot: snapshotMeta(meta) };
}

export function ok(body: unknown, status = 200): ApiResponse {
  return { status, contentType: 'application/json', body };
}
