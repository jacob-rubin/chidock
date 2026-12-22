import type { StationMode } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';

import { ApiError, ErrorCode } from '../errors.js';
import { toSnapshotMeta, toStationDto } from '../presenters.js';
import type { SnapshotMeta, StationDto } from '../schemas.js';
import type { StationRepository } from '../stations/repository.js';
import { withSnapshotErrors } from './stationData.js';

export interface StationServiceDeps {
  stationRepository: StationRepository;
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

export function createStationService({
  stationRepository,
  now,
}: StationServiceDeps): StationService {
  return {
    async findNearby({ lat, lng, mode, min, limit }, log) {
      const at = now();
      return withSnapshotErrors(log, async () => {
        const { stations, fetchedAt } = await stationRepository.nearby({
          point: { lat, lng },
          mode,
          min,
          limit,
          now: at,
        });
        return {
          stations: stations.map(({ station, distanceMeters }) =>
            toStationDto(station, { distanceMeters, mode, min, now: at }),
          ),
          snapshot: toSnapshotMeta(fetchedAt, at),
        };
      });
    },

    async getStation(id, { mode, min }, log) {
      const at = now();
      return withSnapshotErrors(log, async () => {
        const { station, fetchedAt } = await stationRepository.byId(id);
        if (!station) throw new ApiError(404, ErrorCode.StationNotFound, 'Station not found');
        return {
          station: mode ? toStationDto(station, { mode, min, now: at }) : toStationDto(station),
          snapshot: toSnapshotMeta(fetchedAt, at),
        };
      });
    },
  };
}
