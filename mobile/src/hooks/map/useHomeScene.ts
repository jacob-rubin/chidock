import type { LatLng } from '@chidock/shared/mobile';
import { useMemo, useState } from 'react';
import type { Station } from '@/services/api/types';
import { LOOP } from '@/constants/mapCenter';
import { DEFAULT_SPAN_METERS } from '@/constants/mapCenter';
import {
  CameraKind,
  MarkerKind,
  type SceneCamera,
  type SceneMarker,
  type SceneRoute,
} from '@/types/mapTypes';
import { usePublishedScene } from '@/hooks/map/usePublishedScene';
import { markerTone } from '@/utils/home/homeLogic';

export interface HomeSceneInput {
  stations: readonly Station[];
  position: LatLng | null;
  minBikes: number;
  stale: boolean;
  failed: boolean;
}

const NO_MARKERS: SceneMarker[] = [];
const NO_ROUTES: SceneRoute[] = [];

function centerOn(at: LatLng): SceneCamera {
  return { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS };
}

const initialCamera = centerOn(LOOP);

/** Draws nearby counts on the shared map; returns a recenter action. */
export function useHomeScene({ stations, position, minBikes, stale, failed }: HomeSceneInput) {
  const markers = useMemo(
    () =>
      failed
        ? NO_MARKERS
        : stations.map((station) => ({
            kind: MarkerKind.NearbyStation,
            id: station.id,
            at: { lat: station.lat, lng: station.lng },
            count: station.bikes,
            tone: markerTone(station, minBikes, stale),
          })),
    [failed, stations, minBikes, stale],
  );
  // Center on the first fix. Later fixes and refreshes must preserve a manual pan.
  const [camera, setCamera] = useState<SceneCamera | null>(null);
  if (!camera && position) {
    setCamera(centerOn(position));
  }
  usePublishedScene({
    markers,
    routes: NO_ROUTES,
    dimmed: failed,
    camera: camera ?? initialCamera,
  });

  return () => {
    if (position) setCamera(centerOn(position));
  };
}
