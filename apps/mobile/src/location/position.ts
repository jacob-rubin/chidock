import type { LatLng } from '@chidock/shared/mobile';
import {
  Accuracy,
  getLastKnownPositionAsync,
  watchPositionAsync,
  type LocationObject,
  type LocationSubscription,
} from 'expo-location';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { LocationPermission, useLocationPermission } from './permission';

const usePositionStore = create<{ position: LatLng | null }>(() => ({ position: null }));

/** A cached or live fix older or coarser than this is not a trip origin. */
export const MAX_CACHED_FIX_AGE_MS = 120_000;
export const MAX_FIX_ACCURACY_METERS = 100;

function toLatLng({ coords }: LocationObject): LatLng {
  return { lat: coords.latitude, lng: coords.longitude };
}

function usableFix(location: LocationObject, now = Date.now()): boolean {
  const age = now - location.timestamp;
  const accuracy = location.coords.accuracy;
  return (
    age >= 0 &&
    age <= MAX_CACHED_FIX_AGE_MS &&
    accuracy != null &&
    accuracy >= 0 &&
    accuracy <= MAX_FIX_ACCURACY_METERS
  );
}

export function resetCurrentPosition(): void {
  usePositionStore.setState({ position: null });
}

function subscribeAppState(listener: () => void): () => void {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
}

function useAppActive(): boolean {
  return useSyncExternalStore(subscribeAppState, () => AppState.currentState !== 'background');
}

/** The latest position while location is granted. LocationBinder is what watches. */
export function useCurrentPosition(): LatLng | null {
  const granted = useLocationPermission().status === LocationPermission.Granted;
  const position = usePositionStore((state) => state.position);
  return granted ? position : null;
}

/** The one watch. It runs while location is granted and the app is open. */
export function useBindCurrentPosition(): void {
  const granted = useLocationPermission().status === LocationPermission.Granted;
  const active = useAppActive();

  useEffect(() => {
    if (!granted || !active) {
      return;
    }
    let cancelled = false;
    let subscription: LocationSubscription | null = null;

    getLastKnownPositionAsync({
      maxAge: MAX_CACHED_FIX_AGE_MS,
      requiredAccuracy: MAX_FIX_ACCURACY_METERS,
    })
      .then((last) => {
        if (!cancelled && last && usableFix(last) && !usePositionStore.getState().position) {
          usePositionStore.setState({ position: toLatLng(last) });
        }
      })
      .catch(() => undefined);

    watchPositionAsync({ accuracy: Accuracy.Balanced, distanceInterval: 25 }, (location) => {
      if (!cancelled && usableFix(location)) {
        usePositionStore.setState({ position: toLatLng(location) });
      }
    })
      .then((started) => {
        if (cancelled) {
          started.remove();
        } else {
          subscription = started;
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      subscription?.remove();
      usePositionStore.setState({ position: null });
    };
  }, [granted, active]);
}
