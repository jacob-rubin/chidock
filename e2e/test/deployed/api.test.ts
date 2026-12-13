import { beforeAll, test } from 'vitest';

import { createAppCheckTokenProvider } from '../../src/appCheck.js';
import { loadDeployedConfig, type DeployedConfig } from '../../src/config.js';
import { FailureCode, ensure } from '../../src/failure.js';
import { createApiClient, expectError, expectStatus, type ApiClient } from '../../src/http.js';
import {
  ABSENT_STATION_ID,
  ApiErrorCode,
  ApiPath,
  INVALID_NEARBY_QUERY,
  NEARBY_QUERY,
  PLACES_QUERY,
  TRIP_QUERY,
  stationPath,
} from '../../src/requests.js';
import { Scenario } from '../../src/scenario.js';
import { requireSnapshotFetchedSince } from '../../src/snapshotFreshness.js';
import { validateHealth, validateNearby, validatePlaces, validateTrip } from '../../src/shapes.js';
import { checkStationConsistency } from '../../src/stationPair.js';

let config: DeployedConfig;
let api: ApiClient;

beforeAll(() => {
  config = loadDeployedConfig(process.env);
  api = createApiClient({
    baseUrl: config.apiUrl,
    fetch,
    appCheckToken: createAppCheckTokenProvider(config.appCheck),
  });
});

// D2
test(Scenario.HealthAndVersion, async () => {
  const response = await api.get(ApiPath.Health, { appCheck: false });
  expectStatus(response, 200);
  ensure(validateHealth(response.body).version === config.appVersion, FailureCode.VersionMismatch);
});

// D3
test(Scenario.AppCheck, async () => {
  const anonymous = await api.get(ApiPath.Nearby, { query: NEARBY_QUERY, appCheck: false });
  expectError(anonymous, 401, ApiErrorCode.AppCheckRequired);
  expectStatus(await api.get(ApiPath.Nearby, { query: NEARBY_QUERY }), 200);
});

// D4: the deployed API must serve the snapshot written by the refresh image just deployed.
test(Scenario.NearbyStations, async () => {
  const response = await api.get(ApiPath.Nearby, { query: NEARBY_QUERY });
  expectStatus(response, 200);
  const nearby = validateNearby(response.body);
  requireSnapshotFetchedSince(nearby.snapshot.fetchedAt, process.env.MIN_SNAPSHOT_FETCHED_AT);
});

// D5: live station IDs change, so the ID comes from a fresh nearby response.
test(Scenario.StationById, async () => {
  await checkStationConsistency(api);
});

// D5: kept separate from the retry loop so its time budget is independent.
test(Scenario.StationNotFound, async () => {
  const response = await api.get(stationPath(ABSENT_STATION_ID));
  expectError(response, 404, ApiErrorCode.StationNotFound);
});

// D6
test(Scenario.Trip, async () => {
  const response = await api.get(ApiPath.Trip, { query: TRIP_QUERY });
  expectStatus(response, 200);
  validateTrip(response.body);
});

// D7: works with either configured maps provider.
test(Scenario.PlaceSearch, async () => {
  const response = await api.get(ApiPath.PlacesSearch, { query: PLACES_QUERY });
  expectStatus(response, 200);
  validatePlaces(response.body);
});

// D8
test(Scenario.Validation, async () => {
  const response = await api.get(ApiPath.Nearby, { query: INVALID_NEARBY_QUERY });
  expectError(response, 400, ApiErrorCode.ValidationError);
});
