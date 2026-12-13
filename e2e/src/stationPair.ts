import { E2eFailure, FailureCode, ensure } from './failure.js';
import { DEFAULT_TIMEOUT_MS, expectStatus, type ApiClient, type ApiResponse } from './http.js';
import { ApiErrorCode, ApiPath, NEARBY_QUERY, stationPath } from './requests.js';
import { errorCode, validateNearby, validateStationResponse, type StationDto } from './shapes.js';

export interface ConsistencyOptions {
  now?: () => number;
  maxAttempts?: number;
  deadlineMs?: number;
  requestTimeoutMs?: number;
}

export interface ConsistencyResult {
  stationId: string;
  attempts: number;
}

const COUNT_FIELDS = ['bikes', 'ebikes', 'docks', 'capacity'] as const satisfies ReadonlyArray<
  keyof StationDto
>;

function stationDisappeared(response: ApiResponse): boolean {
  return response.status === 404 && errorCode(response.body) === ApiErrorCode.StationNotFound;
}

/**
 * Both endpoints read the newest snapshot independently, and dev can publish a new one between
 * the two requests. A station that left the feed returns STATION_NOT_FOUND, and that pair is
 * retried. Counts are compared only when both responses come from the same snapshot.
 */
export async function checkStationConsistency(
  client: ApiClient,
  {
    now = Date.now,
    maxAttempts = 3,
    deadlineMs = 25_000,
    requestTimeoutMs = DEFAULT_TIMEOUT_MS,
  }: ConsistencyOptions = {},
): Promise<ConsistencyResult> {
  const deadline = now() + deadlineMs;
  const timeoutMs = (): number => {
    const remaining = deadline - now();
    if (remaining <= 0) throw new E2eFailure(FailureCode.SnapshotChanged);
    return Math.min(requestTimeoutMs, remaining);
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const nearbyResponse = await client.get(ApiPath.Nearby, {
      query: NEARBY_QUERY,
      timeoutMs: timeoutMs(),
    });
    expectStatus(nearbyResponse, 200);
    const nearby = validateNearby(nearbyResponse.body);
    const [first] = nearby.stations;

    const stationResponse = await client.get(stationPath(first.id), { timeoutMs: timeoutMs() });
    if (stationDisappeared(stationResponse)) continue;
    expectStatus(stationResponse, 200);
    const { station, snapshot } = validateStationResponse(stationResponse.body);

    if (Date.parse(snapshot.fetchedAt) !== Date.parse(nearby.snapshot.fetchedAt)) continue;
    ensure(
      station.id === first.id && COUNT_FIELDS.every((field) => station[field] === first[field]),
      FailureCode.CountMismatch,
    );
    return { stationId: first.id, attempts: attempt };
  }
  throw new E2eFailure(FailureCode.SnapshotChanged);
}
