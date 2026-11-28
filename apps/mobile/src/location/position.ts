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

function toLatLng({ coords }: LocationObject): LatLng {
  return { lat: coords.latitude, lng: coords.longitude };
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

    getLastKnownPositionAsync()
      .then((last) => {
        if (!cancelled && last && !usePositionStore.getState().position) {
          usePositionStore.setState({ position: toLatLng(last) });
        }
      })
      .catch(() => undefined);

    watchPositionAsync({ accuracy: Accuracy.Balanced, distanceInterval: 25 }, (location) =>
      usePositionStore.setState({ position: toLatLng(location) }),
    )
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
    };
  }, [granted, active]);
}
