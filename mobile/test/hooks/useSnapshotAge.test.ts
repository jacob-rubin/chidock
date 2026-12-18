import { act, renderHook } from '@testing-library/react-native';
import { useSnapshotAge } from '@/hooks/useSnapshotAge';
import { useSnapshotStore } from '@/stores/snapshotStore';

const RECEIVED_AT = new Date('2026-11-27T12:00:00Z');
const meta = { fetchedAt: '2026-11-27T11:59:20Z', ageSeconds: 40, stale: false };

describe('useSnapshotAge', () => {
  beforeEach(() => {
    useSnapshotStore.setState(useSnapshotStore.getInitialState());
    jest.useFakeTimers({ now: RECEIVED_AT });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('updates when a response arrives and every 10 seconds after', async () => {
    const { result } = await renderHook(() => useSnapshotAge());
    expect(result.current).toBeNull();

    await act(async () => {
      useSnapshotStore.getState().record(meta, new Date());
    });
    expect(result.current).toEqual({ ageSeconds: 40, stale: false });

    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(result.current).toEqual({ ageSeconds: 50, stale: false });
  });

  test('shares one clock, stops it after the last reader and catches up on remount', async () => {
    const start = jest.spyOn(globalThis, 'setInterval');
    const stop = jest.spyOn(globalThis, 'clearInterval');
    const first = await renderHook(() => useSnapshotAge());
    const second = await renderHook(() => useSnapshotAge());
    await act(async () => {
      useSnapshotStore.getState().record(meta, new Date());
    });
    expect(start).toHaveBeenCalledTimes(1);
    const timer = start.mock.results[0]?.value;
    await first.unmount();
    expect(stop).not.toHaveBeenCalledWith(timer);
    await second.unmount();
    expect(stop).toHaveBeenCalledWith(timer);
    jest.advanceTimersByTime(30_000);
    const third = await renderHook(() => useSnapshotAge());
    expect(third.result.current).toEqual({ ageSeconds: 70, stale: false });
    await third.unmount();
  });
});
