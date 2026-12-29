import type { LatLng } from '@chidock/shared/mobile';
import { create } from 'zustand';
import { requestPermission } from '@/services/locationService';
import { LocationPermission } from '@/types/locationPermission';
import { isOutsideChicago } from '@/utils/geo/isOutsideChicago';

interface LocationState {
  status: LocationPermission | null;
  position: LatLng | null;
  /** When the rider was at position, in epoch milliseconds. */
  locatedAt: number | null;
  isCached: boolean;
  setPermission: (status: LocationPermission) => void;
  request: () => Promise<LocationPermission>;
  /** Forgets the permission and position so the next foreground visit reads both again. */
  clearSession: () => void;
}

const NO_LOCATION = { position: null, locatedAt: null, isCached: false };

export const useLocationStore = create<LocationState>((set, get) => ({
  status: null,
  ...NO_LOCATION,
  setPermission: (status) =>
    set(status === LocationPermission.Granted ? { status } : { status, ...NO_LOCATION }),
  request: async () => {
    const status = await requestPermission();
    get().setPermission(status);
    return status;
  },
  clearSession: () => set({ status: null, ...NO_LOCATION }),
}));

export const useLocationPermission = (): LocationPermission | null =>
  useLocationStore((state) => state.status);

export function useCurrentPosition(): LatLng | null {
  return useLocationStore((state) =>
    state.status === LocationPermission.Granted ? state.position : null,
  );
}

export interface ChicagoLocation {
  permission: LocationPermission | null;
  position: LatLng | null;
  outsideChicago: boolean;
  canUseLocation: boolean;
}

export function useChicagoLocation(): ChicagoLocation {
  const permission = useLocationPermission();
  const currentPosition = useCurrentPosition();
  const outsideChicago = currentPosition !== null && isOutsideChicago(currentPosition);
  return {
    permission,
    position: outsideChicago ? null : currentPosition,
    outsideChicago,
    canUseLocation: permission === LocationPermission.Granted && !outsideChicago,
  };
}
