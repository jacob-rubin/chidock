import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { useEffect, useState } from 'react';
import { DEFAULT_SPAN_METERS, LOOP } from '@/constants';
import {
  useChicagoPosition,
  useCurrentPosition,
  useLocationPermission,
  useLocationStore,
} from '@/stores/locationStore';
import { LocationPermission } from '@/types/locationPermission';
import { CameraKind } from '@/types/mapTypes';

const LOCATION_WAIT_MS = 1_000;
const CORRECTION_DISTANCE_METERS = 100;

function centerOn(at: LatLng) {
  return { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS } as const;
}

type CenterCamera = ReturnType<typeof centerOn>;

const LOOP_CAMERA = centerOn(LOOP);

interface RiderView {
  camera: CenterCamera;
  allowCorrection: boolean;
}

/** Centers on the first location. If it was cached, a live one far from it moves the map once more. */
function recenterIfNeeded(
  view: RiderView | null,
  position: LatLng | null,
  isCached: boolean,
): RiderView | null {
  if (!position) return null;
  if (!view) return { camera: centerOn(position), allowCorrection: isCached };

  const canCorrect = view.allowCorrection && !isCached;
  if (!canCorrect) return view;

  const isFarOff = haversineMeters(view.camera.at, position) > CORRECTION_DISTANCE_METERS;
  return { camera: isFarOff ? centerOn(position) : view.camera, allowCorrection: false };
}

/** True for up to a second while location is allowed but no reading has arrived. */
function useIsWaitingForLocation(
  permission: LocationPermission | null,
  position: LatLng | null,
): boolean {
  const needsLocation = permission === LocationPermission.Granted && !position;
  const [timedOut, setTimedOut] = useState(false);
  if (!needsLocation && timedOut) setTimedOut(false);

  useEffect(() => {
    if (!needsLocation) return;
    const timer = setTimeout(() => setTimedOut(true), LOCATION_WAIT_MS);
    return () => clearTimeout(timer);
  }, [needsLocation]);

  return needsLocation && !timedOut;
}

/** The Loop when there is no rider to show, or null while a reading may still arrive. */
function fallbackCamera(
  permission: LocationPermission | null,
  position: LatLng | null,
  isWaiting: boolean,
): CenterCamera | null {
  return permission === null || position || isWaiting ? null : LOOP_CAMERA;
}

/** Home's map camera. Bike searches follow every reading, but the camera mostly stays put. */
export function useMapCamera() {
  const permission = useLocationPermission();
  const position = useChicagoPosition();
  const isCached = useLocationStore((state) => state.isCached);
  const isWaiting = useIsWaitingForLocation(permission, useCurrentPosition());
  const fallback = fallbackCamera(permission, position, isWaiting);

  const [view, setView] = useState<RiderView | null>(null);
  const nextView = recenterIfNeeded(view, position, isCached);
  if (nextView !== view) setView(nextView);

  function recenter() {
    if (position) setView({ camera: centerOn(position), allowCorrection: false });
  }

  const nearbyCenter = position ?? fallback?.at ?? null;
  const camera = view?.camera ?? fallback;
  return { nearbyCenter, camera, recenter };
}
