import { useMemo } from 'react';
import type { Station } from '@/services/api/types';
import { MarkerKind, type SceneCamera, type SceneMarker, type SceneRoute } from '@/types/mapTypes';
import { usePublishedScene } from '@/hooks/map/usePublishedScene';
import { markerTone } from '@/utils/home/homeLogic';

export interface HomeSceneInput {
  stations: readonly Station[];
  camera: SceneCamera | null;
  minBikes: number;
  stale: boolean;
  failed: boolean;
}

const NO_MARKERS: SceneMarker[] = [];
const NO_ROUTES: SceneRoute[] = [];

export function useHomeScene({ stations, camera, minBikes, stale, failed }: HomeSceneInput): void {
  const markers = useMemo(
    () =>
      failed
        ? NO_MARKERS
        : stations.map((station): SceneMarker => ({
            kind: MarkerKind.NearbyStation,
            id: station.id,
            at: { lat: station.lat, lng: station.lng },
            count: station.bikes,
            ebikes: station.ebikes,
            tone: markerTone(station, minBikes, stale),
          })),
    [failed, stations, minBikes, stale],
  );
  usePublishedScene({ markers, routes: NO_ROUTES, dimmed: failed, camera });
}
