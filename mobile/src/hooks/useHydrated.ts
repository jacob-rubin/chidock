import { useSyncExternalStore } from 'react';

interface PersistedStore {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (listener: () => void) => () => void;
  };
}

/** True once a persisted store has loaded from AsyncStorage. */
export function useHydrated({ persist }: PersistedStore): boolean {
  return useSyncExternalStore(persist.onFinishHydration, persist.hasHydrated);
}
