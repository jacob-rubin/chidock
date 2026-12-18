import { create } from 'zustand';
import type { SnapshotMeta } from '@/services/api/types';

interface SnapshotState {
  latest: { meta: SnapshotMeta; receivedAtMs: number } | null;
  nowMs: number;
  record: (meta: SnapshotMeta, receivedAt: Date) => void;
  tick: () => void;
}

export const useSnapshotStore = create<SnapshotState>((set) => ({
  latest: null,
  nowMs: 0,
  record: (meta, receivedAt) =>
    set((state) => {
      // A slow response can carry an older snapshot than one already shown.
      if (state.latest && Date.parse(meta.fetchedAt) < Date.parse(state.latest.meta.fetchedAt)) {
        return state;
      }
      const receivedAtMs = receivedAt.getTime();
      return { latest: { meta, receivedAtMs }, nowMs: receivedAtMs };
    }),
  tick: () => set({ nowMs: Date.now() }),
}));
