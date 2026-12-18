import { useSyncExternalStore } from 'react';
import { snapshotStore, type SnapshotAge } from '@/services/api/snapshotStatus';

export function useSnapshotAge(): SnapshotAge | null {
  return useSyncExternalStore(snapshotStore.subscribe, snapshotStore.current);
}
