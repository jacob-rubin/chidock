import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { useEffect, useState } from 'react';
import { DEFAULT_SPAN_METERS, LOOP } from '@/constants/mapCenter';
import {
  useCurrentPosition,
  useLocationPermission,
  useLocationStore,
} from '@/stores/locationStore';
import { LocationPermission } from '@/types/locationPermission';
import { CameraKind } from '@/types/mapTypes';

const FIRST_FIX_TIMEOUT_MS = 1_000;
const CORRECTION_DISTANCE_METERS = 100;

function centerOn(at: LatLng) {
  return { kind: CameraKind.Center, at, spanMeters: DEFAULT_SPAN_METERS } as const;
}

const LOOP_CAMERA = centerOn(LOOP);

function useFallbackCamera(permission: LocationPermission | null, position: LatLng | null) {
  const needsFix = permission === LocationPermission.Granted && !position;
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!needsFix) return;
    const timer = setTimeout(() => setTimedOut(true), FIRST_FIX_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [needsFix]);

  if (!needsFix && timedOut) setTimedOut(false);
  if (permission === null || position) return null;
  return needsFix && !timedOut ? null : LOOP_CAMERA;
}

interface RiderView {
  camera: ReturnType<typeof centerOn>;
  allowCorrection: boolean;
}

/** Nearby searches follow the rider. Keep the camera stable so updates preserve manual pans. */
export function useHomeMapLocation() {
  const permission = useLocationPermission();
  const position = useCurrentPosition();
  const isCached = useLocationStore((state) => state.isCached);
  const fallback = useFallbackCamera(permission, position);
  const [view, setView] = useState<RiderView | null>(null);

  if (!position && view) {
    setView(null);
  } else if (position && !view) {
    setView({ camera: centerOn(position), allowCorrection: isCached });
  } else if (position && view?.allowCorrection && !isCached) {
    const distance = haversineMeters(view.camera.at, position);
    const camera = distance > CORRECTION_DISTANCE_METERS ? centerOn(position) : view.camera;
    setView({ camera, allowCorrection: false });
  }

  function recenter() {
    if (position) setView({ camera: centerOn(position), allowCorrection: false });
  }

  const nearbyCenter = position ?? fallback?.at ?? null;
  const camera = view?.camera ?? fallback;
  return { permission, position, nearbyCenter, camera, recenter };
}
