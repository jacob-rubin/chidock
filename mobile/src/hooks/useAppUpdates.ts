import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useActiveTrip } from '@/stores/tripStore';

export function useAppUpdates(): void {
  const { isUpdatePending, isRestarting } = Updates.useUpdates();
  const activeTrip = useActiveTrip();
  const [downloadedUpdate, setDownloadedUpdate] = useState(false);
  const checkingRef = useRef(false);
  const reloadingRef = useRef(false);

  const readyToReload = isUpdatePending || downloadedUpdate;

  useEffect(() => {
    if (
      !Updates.isEnabled ||
      !readyToReload ||
      activeTrip ||
      isRestarting ||
      reloadingRef.current
    ) {
      return;
    }
    reloadingRef.current = true;
    void Updates.reloadAsync().catch(() => {
      reloadingRef.current = false;
    });
  }, [activeTrip, isRestarting, readyToReload]);

  useEffect(() => {
    if (!Updates.isEnabled) {
      return;
    }
    let mounted = true;

    async function checkAndDownload() {
      if (checkingRef.current) {
        return;
      }
      checkingRef.current = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!mounted || (!result.isAvailable && !result.isRollBackToEmbedded)) {
          return;
        }
        const fetched = await Updates.fetchUpdateAsync();
        if (mounted && (fetched.isNew || fetched.isRollBackToEmbedded)) {
          setDownloadedUpdate(true);
        }
      } catch {
        // Offline riders and transient Expo errors must never interrupt the app.
      } finally {
        checkingRef.current = false;
      }
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkAndDownload();
      }
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
}
