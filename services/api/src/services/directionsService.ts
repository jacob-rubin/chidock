import { haversineMeters, type LatLng } from '@chidock/shared';

import { ApiError, ErrorCode } from '../errors.js';
import { translateMapsErrors } from '../maps/errors.js';
import type { MapsProvider } from '../maps/types.js';
import { fetchLeg } from '../trip/planTrip.js';
import type { LegKind, TripLeg } from '../trip/types.js';

/** About the width of the Divvy service area; keeps the endpoint from proxying long routes. */
export const MAX_DIRECTIONS_METERS = 25_000;

export interface DirectionsServiceDeps {
  maps: MapsProvider;
}

export interface DirectionsQuery {
  from: LatLng;
  to: LatLng;
  mode: LegKind;
}

export interface DirectionsService {
  directions(query: DirectionsQuery): Promise<{ leg: TripLeg }>;
}

export function createDirectionsService({ maps }: DirectionsServiceDeps): DirectionsService {
  return {
    async directions({ from, to, mode }) {
      if (haversineMeters(from, to) > MAX_DIRECTIONS_METERS) {
        throw new ApiError(400, ErrorCode.ValidationError, 'Points are too far apart');
      }
      return { leg: await translateMapsErrors(fetchLeg(maps, mode, from, to)) };
    },
  };
}
