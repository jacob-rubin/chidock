import type { LatLng } from '@chidock/shared/mobile';
import {
  Accuracy,
  getForegroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  type LocationPermissionResponse,
  getLastKnownPositionAsync,
  watchPositionAsync,
  type LocationObject,
  type LocationSubscription,
} from 'expo-location';
import { LocationPermission } from '@/types/locationPermission';

function toPermission({ status }: Pick<LocationPermissionResponse, 'status'>): LocationPermission {
  return (
    Object.values(LocationPermission).find((value) => value === String(status)) ??
    LocationPermission.Undetermined
  );
}

function toLatLng({ coords }: LocationObject): LatLng {
  return { lat: coords.latitude, lng: coords.longitude };
}

const MAX_FIX_AGE_MS = 60_000;
const MAX_CACHED_ACCURACY_METERS = 200;

// Trip mode checks arrival within 30 m, so it needs fixes every few metres.
const watchOptions = {
  everyday: { accuracy: Accuracy.Balanced, distanceInterval: 25 },
  navigation: { accuracy: Accuracy.BestForNavigation, distanceInterval: 5 },
};

export async function readPermission(): Promise<LocationPermission> {
  try {
    return toPermission(await getForegroundPermissionsAsync());
  } catch {
    return LocationPermission.Undetermined;
  }
}

export async function requestPermission(): Promise<LocationPermission> {
  try {
    return toPermission(await requestForegroundPermissionsAsync());
  } catch {
    return LocationPermission.Denied;
  }
}

interface PositionFix {
  position: LatLng;
  fixedAt: number;
  isCached: boolean;
}

export function watchPosition(
  onPosition: (fix: PositionFix) => void,
  navigation = false,
): () => void {
  let cancelled = false;
  let subscription: LocationSubscription | undefined;
  const startedAt = Date.now();
  let latestFix = 0;

  function report(location: LocationObject, isCached: boolean) {
    const { timestamp, coords } = location;
    if (cancelled || timestamp < latestFix || Date.now() - timestamp > MAX_FIX_AGE_MS) return;
    if (isCached) {
      if (timestamp === latestFix) return;
      if (coords.accuracy === null || coords.accuracy > MAX_CACHED_ACCURACY_METERS) return;
    }
    latestFix = timestamp;
    onPosition({ position: toLatLng(location), fixedAt: timestamp, isCached });
  }

  void getLastKnownPositionAsync({
    maxAge: MAX_FIX_AGE_MS,
    requiredAccuracy: MAX_CACHED_ACCURACY_METERS,
  })
    .then((cached) => {
      if (cached) report(cached, true);
    })
    .catch(() => undefined);

  watchPositionAsync(navigation ? watchOptions.navigation : watchOptions.everyday, (location) => {
    // Core Location can replay an earlier fix as the first watch event.
    report(location, location.timestamp < startedAt);
  })
    .then((started) => {
      if (cancelled) started.remove();
      else subscription = started;
    })
    .catch(() => undefined);

  return () => {
    cancelled = true;
    subscription?.remove();
  };
}
