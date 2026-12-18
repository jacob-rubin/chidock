import { STALE_SNAPSHOT_SECONDS } from '@chidock/shared/mobile';
import { useSyncExternalStore } from 'react';
import type { SnapshotMeta } from './types';

const TICK_MS = 10_000;

export interface SnapshotAge {
  ageSeconds: number;
  stale: boolean;
}

export interface SnapshotStore {
  record(meta: SnapshotMeta, receivedAt: Date): void;
  age(now: Date): SnapshotAge | null;
  subscribe(listener: () => void): () => void;
  current(): SnapshotAge | null;
}

export function createSnapshotStore(): SnapshotStore {
  let latest: { meta: SnapshotMeta; receivedAt: Date } | null = null;
  let view: SnapshotAge | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<() => void>();

  function age(now: Date): SnapshotAge | null {
    if (!latest) {
      return null;
    }
    const elapsedMs = Math.max(0, now.getTime() - latest.receivedAt.getTime());
    const ageSeconds = latest.meta.ageSeconds + Math.floor(elapsedMs / 1000);
    return { ageSeconds, stale: latest.meta.stale || ageSeconds > STALE_SNAPSHOT_SECONDS };
  }

  function refresh(now: Date): void {
    view = age(now);
    listeners.forEach((listener) => listener());
  }

  return {
    record(meta, receivedAt) {
      // A slow response can carry an older snapshot than one already shown.
      if (latest && Date.parse(meta.fetchedAt) < Date.parse(latest.meta.fetchedAt)) {
        return;
      }
      latest = { meta, receivedAt };
      refresh(receivedAt);
    },
    age,
    subscribe(listener) {
      listeners.add(listener);
      if (!timer) {
        view = age(new Date());
        timer = setInterval(() => refresh(new Date()), TICK_MS);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    current: () => view,
  };
}

const store = createSnapshotStore();

export function recordSnapshot(meta: SnapshotMeta, receivedAt: Date): void {
  store.record(meta, receivedAt);
}

export function snapshotAge(now: Date): SnapshotAge | null {
  return store.age(now);
}

export function useSnapshotAge(): SnapshotAge | null {
  return useSyncExternalStore(store.subscribe, store.current);
}
