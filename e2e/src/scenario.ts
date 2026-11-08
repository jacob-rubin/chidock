/** Deployed test titles; the safe reporter prints only these names. */
export enum Scenario {
  RefreshAndSnapshot = 'refresh-and-snapshot',
  HealthAndVersion = 'health-and-version',
  AppCheck = 'app-check',
  NearbyStations = 'nearby-stations',
  StationById = 'station-by-id',
  StationNotFound = 'station-not-found',
  Trip = 'trip',
  PlaceSearch = 'place-search',
  Validation = 'validation',
}

const SCENARIOS = new Set<string>(Object.values(Scenario));

export function isScenario(value: unknown): value is Scenario {
  return typeof value === 'string' && SCENARIOS.has(value);
}
