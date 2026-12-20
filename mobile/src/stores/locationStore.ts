import type { LatLng } from '@chidock/shared/mobile';
import { create } from 'zustand';
import { requestPermission } from '@/services/locationService';
import { LocationPermission } from '@/types/locationPermission';

interface LocationState {
  status: LocationPermission | null;
  position: LatLng | null;
  setPermission: (status: LocationPermission) => void;
  request: () => Promise<LocationPermission>;
}

export const useLocationStore = create<LocationState>((set, get) => ({
  status: null,
  position: null,
  setPermission: (status) =>
    set(status === LocationPermission.Granted ? { status } : { status, position: null }),
  request: async () => {
    const status = await requestPermission();
    get().setPermission(status);
    return status;
  },
}));

export const useLocationPermission = (): LocationPermission | null =>
  useLocationStore((state) => state.status);

export const requestLocationPermission = (): Promise<LocationPermission> =>
  useLocationStore.getState().request();

export function useCurrentPosition(): LatLng | null {
  return useLocationStore((state) =>
    state.status === LocationPermission.Granted ? state.position : null,
  );
}
