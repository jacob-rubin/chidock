import type { LatLng } from '@chidock/shared/mobile';
import { useCallback, useEffect, useRef } from 'react';
import type { Station } from '../api/types';
import { LOOP } from '../geo/constants';
import { DEFAULT_SPAN_METERS } from '../map/MapCanvas';
import { CameraKind, MarkerKind, useMapScene, type SceneMarker } from '../map/scene';
import { markerTone } from './logic';

export interface HomeSceneInput {
  stations: readonly Station[];
  position: LatLng | null;
  minBikes: number;
  stale: boolean;
  failed: boolean;
}

function centerOn(at: LatLng): void {
  useMapScene
    .getState()
    .setScene({ camera: { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS } });
}

/** Draws nearby counts on the shared map; returns a recenter action. */
export function useHomeScene({ stations, position, minBikes, stale, failed }: HomeSceneInput) {
  const centeredOnRider = useRef(false);

  useEffect(() => {
    const markers: SceneMarker[] = failed
      ? []
      : stations.map((station) => ({
          kind: MarkerKind.NearbyStation,
          id: station.id,
          at: { lat: station.lat, lng: station.lng },
          count: station.bikes,
          tone: markerTone(station, minBikes, stale),
        }));
    useMapScene.getState().setScene({ markers, routes: [], dimmed: failed });
  }, [stations, minBikes, stale, failed]);

  useEffect(() => {
    if (!position) {
      centerOn(LOOP);
    }
    return () => useMapScene.getState().resetScene();
    // Only on first show; later moves never pull the camera away from where the rider panned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (position && !centeredOnRider.current) {
      centeredOnRider.current = true;
      centerOn(position);
    }
  }, [position]);

  return useCallback(() => {
    if (position) {
      centerOn(position);
    }
  }, [position]);
}
