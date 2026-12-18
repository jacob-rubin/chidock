import { act, renderHook } from '@testing-library/react-native';
import { createSnapshotStore, recordSnapshot } from '@/services/api/snapshotStatus';
import { useSnapshotAge } from '@/hooks/useSnapshotAge';
import type { SnapshotMeta } from '@/services/api/types';

const RECEIVED_AT = new Date('2026-11-27T12:00:00Z');

function meta(fetchedAt: string, ageSeconds: number, stale = false): SnapshotMeta {
  return { fetchedAt, ageSeconds, stale };
}

function secondsAfter(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

describe('createSnapshotStore', () => {
  test('has no age before any response', () => {
    expect(createSnapshotStore().age(RECEIVED_AT)).toBeNull();
  });

  test('adds the time since the response arrived to the server age', () => {
    const store = createSnapshotStore();
    store.record(meta('2026-11-27T11:59:20Z', 40), RECEIVED_AT);

    expect(store.age(RECEIVED_AT)).toEqual({ ageSeconds: 40, stale: false });
    expect(store.age(secondsAfter(RECEIVED_AT, 25.9))).toEqual({ ageSeconds: 65, stale: false });
  });

  test('becomes stale once the age passes 600 seconds', () => {
    const store = createSnapshotStore();
    store.record(meta('2026-11-27T11:50:10Z', 590), RECEIVED_AT);

    expect(store.age(secondsAfter(RECEIVED_AT, 10))).toEqual({ ageSeconds: 600, stale: false });
    expect(store.age(secondsAfter(RECEIVED_AT, 11))).toEqual({ ageSeconds: 601, stale: true });
  });

  test('stays stale when the server said so', () => {
    const store = createSnapshotStore();
    store.record(meta('2026-11-27T11:59:50Z', 10, true), RECEIVED_AT);

    expect(store.age(RECEIVED_AT)).toEqual({ ageSeconds: 10, stale: true });
  });

  test('keeps the newest snapshot when an older one arrives later', () => {
    const store = createSnapshotStore();
    store.record(meta('2026-11-27T11:59:30Z', 30), RECEIVED_AT);
    store.record(meta('2026-11-27T11:55:00Z', 305), secondsAfter(RECEIVED_AT, 5));

    expect(store.age(secondsAfter(RECEIVED_AT, 5))).toEqual({ ageSeconds: 35, stale: false });
  });
});

describe('useSnapshotAge', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: RECEIVED_AT });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('updates when a response arrives and every 10 seconds after', async () => {
    const { result } = await renderHook(() => useSnapshotAge());
    expect(result.current).toBeNull();

    await act(async () => {
      recordSnapshot(meta('2026-11-27T11:59:20Z', 40), new Date());
    });
    expect(result.current).toEqual({ ageSeconds: 40, stale: false });

    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(result.current).toEqual({ ageSeconds: 50, stale: false });
  });
});
