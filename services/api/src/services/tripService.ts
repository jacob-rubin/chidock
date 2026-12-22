import type { LatLng } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import type { MapsProvider } from '../maps/types.js';
import { toSnapshotMeta } from '../presenters.js';
import type { SnapshotMeta } from '../schemas.js';
import type { StationRepository } from '../stations/repository.js';
import { routeTrip, selectTrip } from '../trip/planTrip.js';
import type { TripResult } from '../trip/types.js';
import { withSnapshotErrors } from './stationData.js';

export interface TripServiceDeps {
  stationRepository: StationRepository;
  maps: MapsProvider;
  now: () => Date;
}

export interface TripQuery {
  from: LatLng;
  to: LatLng;
  minBikes: number;
  minDocks: number;
}

export type TripResponse = TripResult & { snapshot: SnapshotMeta };

export interface TripService {
  planTrip(query: TripQuery, log: FastifyBaseLogger): Promise<TripResponse>;
}

export function createTripService({ stationRepository, maps, now }: TripServiceDeps): TripService {
  return {
    async planTrip(query, log) {
      const at = now();
      const { plan, fetchedAt } = await withSnapshotErrors(log, () =>
        stationRepository.read(async (reader, fetchedAt) => ({
          plan: await selectTrip({ ...query, now: at }, reader),
          fetchedAt,
        })),
      );
      return { ...(await routeTrip(plan, maps)), snapshot: toSnapshotMeta(fetchedAt, at) };
    },
  };
}
