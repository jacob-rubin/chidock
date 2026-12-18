import type { LatLng } from '@chidock/shared/mobile';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Station } from '@/lib/api/types';
import { LOOP } from '@/lib/geo/constants';
import { DEFAULT_SPAN_METERS } from '@/components/map/MapCanvas';
import {
  CameraKind,
  MarkerKind,
  useMapScene,
  type SceneMarker,
  type SceneRoute,
} from '@/components/map/scene';
import { usePublishedScene } from '@/components/map/usePublishedScene';
import { markerTone } from './logic';

export interface HomeSceneInput {
  stations: readonly Station[];
  position: LatLng | null;
  minBikes: number;
  stale: boolean;
  failed: boolean;
}

const NO_MARKERS: SceneMarker[] = [];
const NO_ROUTES: SceneRoute[] = [];

function centerOn(at: LatLng): void {
  useMapScene
    .getState()
    .setScene({ camera: { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS } });
}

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
  usePublishedScene({ markers, routes: NO_ROUTES, dimmed: failed });

  const centeredOnRider = useRef(false);
  useEffect(() => {
    // The first fix centers the map once. Later fixes leave a pan where the rider left it.
    if (centeredOnRider.current) {
      return;
    }
    if (position) {
      centeredOnRider.current = true;
      centerOn(position);
      return;
    }
    centerOn(LOOP);
  }, [position]);

  return useCallback(() => {
    if (position) {
      centerOn(position);
    }
  }, [position]);
}
