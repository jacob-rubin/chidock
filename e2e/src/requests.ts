/** Fixed public landmarks used only as request inputs; tests never print them. */
const LOOP = { lat: '41.8781', lng: '-87.6298' };
const NAVY_PIER = { lat: '41.8917', lng: '-87.6086' };

export enum ApiPath {
  Health = '/health',
  Nearby = '/v1/stations/nearby',
  Trip = '/v1/trip',
  PlacesSearch = '/v1/places/search',
}

export enum ApiErrorCode {
  AppCheckRequired = 'APP_CHECK_REQUIRED',
  StationNotFound = 'STATION_NOT_FOUND',
  ValidationError = 'VALIDATION_ERROR',
}

enum StationMode {
  Pickup = 'pickup',
}

export const NEARBY_MIN_BIKES = 1;

export const NEARBY_QUERY: Record<string, string> = {
  ...LOOP,
  mode: StationMode.Pickup,
  min: String(NEARBY_MIN_BIKES),
};

export const INVALID_NEARBY_QUERY: Record<string, string> = { ...NEARBY_QUERY, lat: '91' };

export const TRIP_QUERY: Record<string, string> = {
  from: `${LOOP.lat},${LOOP.lng}`,
  to: `${NAVY_PIER.lat},${NAVY_PIER.lng}`,
};

export const PLACES_QUERY: Record<string, string> = { q: 'navy' };

export const ABSENT_STATION_ID = 'chidock-e2e-missing-station';

export function stationPath(id: string): string {
  return `/v1/stations/${encodeURIComponent(id)}`;
}
