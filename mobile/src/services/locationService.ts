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

/** Reports each position with the epoch ms it was fixed; the first may be a cached fix. */
export function watchPosition(
  onPosition: (at: LatLng, fixedAt: number) => void,
  navigation = false,
): () => void {
  let cancelled = false;
  let subscription: LocationSubscription | undefined;
  let receivedFix = false;

  getLastKnownPositionAsync()
    .then((last) => {
      if (!cancelled && last && !receivedFix) onPosition(toLatLng(last), last.timestamp);
    })
    .catch(() => undefined);

  watchPositionAsync(navigation ? watchOptions.navigation : watchOptions.everyday, (location) => {
    if (cancelled) return;
    receivedFix = true;
    onPosition(toLatLng(location), location.timestamp);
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
