import { nearbyStations, type StationMode } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import { ApiError, ErrorCode } from '../errors.js';
import { toSnapshotMeta, toStationDto } from '../presenters.js';
import type { SnapshotMeta, StationDto } from '../schemas.js';
import { requireSnapshot, type SnapshotStore } from '../snapshot/store.js';

export interface StationServiceDeps {
  snapshotStore: SnapshotStore;
  now: () => Date;
}

export interface NearbyStationsQuery {
  lat: number;
  lng: number;
  mode: StationMode;
  min: number;
  limit: number;
}

export interface StationLookupQuery {
  mode?: StationMode;
  min: number;
}

export interface NearbyStationsResult {
  stations: StationDto[];
  snapshot: SnapshotMeta;
}

export interface StationLookupResult {
  station: StationDto;
  snapshot: SnapshotMeta;
}

export interface StationService {
  findNearby(query: NearbyStationsQuery, log: FastifyBaseLogger): Promise<NearbyStationsResult>;
  getStation(
    id: string,
    query: StationLookupQuery,
    log: FastifyBaseLogger,
  ): Promise<StationLookupResult>;
}

export function createStationService({ snapshotStore, now }: StationServiceDeps): StationService {
  return {
    async findNearby({ lat, lng, mode, min, limit }, log) {
      const snapshot = await requireSnapshot(snapshotStore, log);
      const at = now();
      const nowSeconds = Math.floor(at.getTime() / 1000);
      const stations = nearbyStations(
        mode,
        { lat, lng },
        min,
        snapshot.stations,
        nowSeconds,
        limit,
      );
      return {
        stations: stations.map(({ station, distanceMeters }) =>
          toStationDto(station, { distanceMeters, mode, min, now: at }),
        ),
        snapshot: toSnapshotMeta(snapshot, at),
      };
    },

    async getStation(id, { mode, min }, log) {
      const snapshot = await requireSnapshot(snapshotStore, log);
      const station = snapshot.stations.find((s) => s.id === id);
      if (!station) throw new ApiError(404, ErrorCode.StationNotFound, 'Station not found');
      const at = now();
      return {
        station: mode ? toStationDto(station, { mode, min, now: at }) : toStationDto(station),
        snapshot: toSnapshotMeta(snapshot, at),
      };
    },
  };
}
