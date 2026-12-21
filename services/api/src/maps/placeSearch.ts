import type { LatLng } from '@chidock/shared';

import type { Place } from './types.js';

// Approximate Chicago area, including O'Hare and Evanston.
export const CHICAGO_BOUNDS = { north: 42.08, east: -87.52, south: 41.64, west: -87.94 } as const;
export const MAX_PLACES = 5;

export function inChicagoArea({ lat, lng }: LatLng): boolean {
  const { north, east, south, west } = CHICAGO_BOUNDS;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

export function chicagoSuggestions(places: readonly Place[]): Place[] {
  return places.filter(inChicagoArea).slice(0, MAX_PLACES);
}
