import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { readPermission, watchPosition } from '@/services/locationService';
import { useLocationStore } from '@/stores/locationStore';
import { useFollowingRider, useTripStore } from '@/stores/tripStore';
import { LocationPermission } from '@/types/locationPermission';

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
      useLocationStore.getState().setPermission(status);
      setActive(true);
    }

    if (AppState.currentState !== 'background') void refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        generation++;
        setActive(false);
        // An active trip rechecks stations on return using its last fresh location.
        if (!useTripStore.getState().trip) {
          useLocationStore.getState().clearSession();
        }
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
        ({ position, locatedAt, isCached }) =>
          useLocationStore.setState({ position, locatedAt, isCached }),
        navigation,
      );
    }
  }, [active, granted, navigation]);
}
