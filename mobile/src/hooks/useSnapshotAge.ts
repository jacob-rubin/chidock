import { useEffect } from 'react';
import { useSnapshotStore } from '@/stores/snapshotStore';
import type { SnapshotAge } from '@/types/snapshotTypes';
import { snapshotAge } from '@/utils/stations/snapshotAge';

const TICK_MS = 10_000;
let readers = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function watchClock() {
  if (readers === 0) {
    const { tick } = useSnapshotStore.getState();
    tick();
    timer = setInterval(tick, TICK_MS);
  }
  readers++;
  return () => {
    readers--;
    if (readers === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function useSnapshotAge(): SnapshotAge | null {
  const { latest, nowMs } = useSnapshotStore();
  useEffect(watchClock, []);
  return latest && snapshotAge(latest.meta, latest.receivedAtMs, nowMs);
}
