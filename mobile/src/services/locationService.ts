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

const MAX_LOCATION_AGE_MS = 60_000;
const MAX_CACHED_ACCURACY_METERS = 200;

// Trip mode checks arrival within 30 m, so it needs a new location every few metres.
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

interface LocationReading {
  position: LatLng;
  locatedAt: number;
  isCached: boolean;
}

export function watchPosition(
  onPosition: (reading: LocationReading) => void,
  navigation = false,
): () => void {
  let cancelled = false;
  let subscription: LocationSubscription | undefined;
  const startedAt = Date.now();
  let latestTimestamp = 0;

  function report(location: LocationObject, isCached: boolean) {
    const { timestamp, coords } = location;
    // When timestamps match, a live reading replaces a cached one and never the reverse.
    const superseded = isCached ? timestamp <= latestTimestamp : timestamp < latestTimestamp;
    const expired = Date.now() - timestamp > MAX_LOCATION_AGE_MS;
    const tooCoarse = isCached && (coords.accuracy ?? Infinity) > MAX_CACHED_ACCURACY_METERS;
    if (cancelled || superseded || expired || tooCoarse) return;

    latestTimestamp = timestamp;
    onPosition({ position: toLatLng(location), locatedAt: timestamp, isCached });
  }

  void getLastKnownPositionAsync({
    maxAge: MAX_LOCATION_AGE_MS,
    requiredAccuracy: MAX_CACHED_ACCURACY_METERS,
  })
    .then((cached) => {
      if (cached) report(cached, true);
    })
    .catch(() => undefined);

  watchPositionAsync(navigation ? watchOptions.navigation : watchOptions.everyday, (location) => {
    // Core Location can replay an earlier location as the first watch event.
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
