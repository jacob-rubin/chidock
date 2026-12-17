import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { LocationPermission, useLocationPermission } from '@/lib/location/permission';
import { useSettings } from '@/lib/storage/settingsStore';
import { useHydrated } from '@/lib/storage/useHydrated';

export interface LaunchState {
  settingsLoaded: boolean;
  permission: LocationPermission | null;
  welcomeSeen: boolean;
}

export function shouldShowWelcome({
  settingsLoaded,
  permission,
  welcomeSeen,
}: LaunchState): boolean {
  return settingsLoaded && permission === LocationPermission.Undetermined && !welcomeSeen;
}

/** Opens the first-launch welcome over the map once settings and the permission are known. */
export function useLaunchRouting(): void {
  const settingsLoaded = useHydrated(useSettings);
  const welcomeSeen = useSettings((state) => state.welcomeSeen);
  const permission = useLocationPermission().status;
  const opened = useRef(false);

  useEffect(() => {
    if (!opened.current && shouldShowWelcome({ settingsLoaded, permission, welcomeSeen })) {
      opened.current = true;
      router.push('/welcome');
    }
  }, [settingsLoaded, permission, welcomeSeen]);
}
