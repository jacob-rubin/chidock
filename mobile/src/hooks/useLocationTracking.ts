import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { readLastKnownPosition, readPermission, watchPosition } from '@/services/locationService';
import { useLocationStore } from '@/stores/locationStore';
import { useFollowingRider } from '@/stores/tripStore';
import { LocationPermission } from '@/types/locationPermission';

// Wait briefly for a cached fix so Home doesn't load stations around the Loop first.
const INITIAL_FIX_TIMEOUT_MS = 250;

function readCachedWithTimeout() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    readLastKnownPosition(),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), INITIAL_FIX_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function useLocationTracking(): void {
  const granted = useLocationStore((state) => state.status === LocationPermission.Granted);
  // One watch for the whole app; trip mode switches it to navigation accuracy.
  const navigation = useFollowingRider();
  const [active, setActive] = useState(false);

  useEffect(() => {
    let generation = 0;
    async function refresh() {
      const current = ++generation;
      const status = await readPermission();
      if (current !== generation) return;
      const needsFix =
        status === LocationPermission.Granted && useLocationStore.getState().position === null;
      const cached = needsFix ? await readCachedWithTimeout() : null;
      if (current !== generation) return;
      if (cached && useLocationStore.getState().position === null) {
        useLocationStore.setState({ status, ...cached });
      } else {
        useLocationStore.getState().setPermission(status);
      }
      setActive(true);
    }

    if (AppState.currentState !== 'background') void refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        generation++;
        setActive(false);
      } else if (next === 'active') {
        void refresh();
      }
    });
    return () => {
      generation++;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (active && granted) {
      return watchPosition(
        (position, fixedAt) => useLocationStore.setState({ position, fixedAt }),
        navigation,
      );
    }
  }, [active, granted, navigation]);
}
