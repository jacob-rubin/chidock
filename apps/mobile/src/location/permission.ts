import {
  getForegroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  type LocationPermissionResponse,
} from 'expo-location';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

export enum LocationPermission {
  Undetermined = 'undetermined',
  Granted = 'granted',
  Denied = 'denied',
}

export interface LocationPermissionState {
  /** Null until iOS has answered. */
  status: LocationPermission | null;
  request: () => Promise<LocationPermission>;
}

function toPermission({ status }: Pick<LocationPermissionResponse, 'status'>): LocationPermission {
  return (
    Object.values(LocationPermission).find((value) => value === String(status)) ??
    LocationPermission.Undetermined
  );
}

const usePermissionStore = create<{ status: LocationPermission | null }>(() => ({ status: null }));

async function refresh(): Promise<void> {
  try {
    usePermissionStore.setState({ status: toPermission(await getForegroundPermissionsAsync()) });
  } catch {
    usePermissionStore.setState({ status: LocationPermission.Undetermined });
  }
}

async function request(): Promise<LocationPermission> {
  let status: LocationPermission;
  try {
    status = toPermission(await requestForegroundPermissionsAsync());
  } catch {
    status = LocationPermission.Denied;
  }
  usePermissionStore.setState({ status });
  return status;
}

export function resetLocationPermission(): void {
  usePermissionStore.setState({ status: null });
}

/** The shared status. LocationBinder is what refreshes it. */
export function useLocationPermission(): LocationPermissionState {
  const status = usePermissionStore((state) => state.status);
  return { status, request };
}

/** One subscription for the app. iOS Settings can change the answer while we are backgrounded. */
export function useBindLocationPermission(): void {
  useEffect(() => {
    if (usePermissionStore.getState().status === null) {
      void refresh();
    }
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void refresh();
      }
    });
    return () => subscription.remove();
  }, []);
}
