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

export function watchPosition(onPosition: (at: LatLng) => void): () => void {
  let cancelled = false;
  let subscription: LocationSubscription | undefined;
  let receivedFix = false;

  getLastKnownPositionAsync()
    .then((last) => {
      if (!cancelled && last && !receivedFix) onPosition(toLatLng(last));
    })
    .catch(() => undefined);

  watchPositionAsync({ accuracy: Accuracy.Balanced, distanceInterval: 25 }, (location) => {
    if (cancelled) return;
    receivedFix = true;
    onPosition(toLatLng(location));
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
