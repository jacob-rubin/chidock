import type { LatLng } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import type { MapsProvider } from '../maps/types.js';
import { toSnapshotMeta } from '../presenters.js';
import type { SnapshotMeta } from '../schemas.js';
import { requireSnapshot, type SnapshotStore } from '../snapshot/store.js';
import { planTrip } from '../trip/planTrip.js';
import type { TripResult } from '../trip/types.js';

export interface TripServiceDeps {
  snapshotStore: SnapshotStore;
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

export function createTripService({ snapshotStore, maps, now }: TripServiceDeps): TripService {
  return {
    async planTrip(query, log) {
      const snapshot = await requireSnapshot(snapshotStore, log);
      const at = now();
      const trip = await planTrip({ ...query, snapshot, maps, now: at });
      return { ...trip, snapshot: toSnapshotMeta(snapshot, at) };
    },
  };
}
