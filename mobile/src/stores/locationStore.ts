import type { LatLng } from '@chidock/shared/mobile';
import { create } from 'zustand';
import { requestPermission } from '@/services/locationService';
import { LocationPermission } from '@/types/locationPermission';

interface LocationState {
  status: LocationPermission | null;
  position: LatLng | null;
  /** Epoch ms of the fix behind position; cached fixes can be minutes old. */
  fixedAt: number | null;
  setPermission: (status: LocationPermission) => void;
  request: () => Promise<LocationPermission>;
}

export const useLocationStore = create<LocationState>((set, get) => ({
  status: null,
  position: null,
  fixedAt: null,
  setPermission: (status) =>
    set(
      status === LocationPermission.Granted
        ? { status }
        : { status, position: null, fixedAt: null },
    ),
  request: async () => {
    const status = await requestPermission();
    get().setPermission(status);
    return status;
  },
}));

export const useLocationPermission = (): LocationPermission | null =>
  useLocationStore((state) => state.status);

export function useCurrentPosition(): LatLng | null {
  return useLocationStore((state) =>
    state.status === LocationPermission.Granted ? state.position : null,
  );
}
