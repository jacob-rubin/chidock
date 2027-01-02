import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useAppUpdates } from '@/hooks/useAppUpdates';
import { useTripStore } from '@/stores/tripStore';
import { activeTrip } from '@/test/fixtures/activeTrip';

const mockUpdates = {
  isEnabled: true,
  isUpdatePending: false,
  isRestarting: false,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
};

jest.mock('expo-updates', () => ({
  get isEnabled() {
    return mockUpdates.isEnabled;
  },
  useUpdates: () => ({
    isUpdatePending: mockUpdates.isUpdatePending,
    isRestarting: mockUpdates.isRestarting,
  }),
  checkForUpdateAsync: (...args: unknown[]) => mockUpdates.checkForUpdateAsync(...args),
  fetchUpdateAsync: (...args: unknown[]) => mockUpdates.fetchUpdateAsync(...args),
  reloadAsync: (...args: unknown[]) => mockUpdates.reloadAsync(...args),
}));

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('useAppUpdates', () => {
  let listeners: Array<(state: AppStateStatus) => void>;

  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener);
      return {
        remove: jest.fn(() => {
          listeners = listeners.filter((entry) => entry !== listener);
        }),
      };
    });
    mockUpdates.isEnabled = true;
    mockUpdates.isUpdatePending = false;
    mockUpdates.isRestarting = false;
    mockUpdates.checkForUpdateAsync.mockReset().mockResolvedValue({
      isAvailable: false,
      isRollBackToEmbedded: false,
    });
    mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue({
      isNew: true,
      isRollBackToEmbedded: false,
    });
    mockUpdates.reloadAsync.mockReset().mockResolvedValue(undefined);
    useTripStore.getState().clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    useTripStore.getState().clear();
  });

  async function emitAppState(next: AppStateStatus) {
    await act(async () => {
      for (const listener of [...listeners]) {
        listener(next);
      }
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  test('does nothing when expo-updates is disabled', async () => {
    mockUpdates.isEnabled = false;
    mockUpdates.isUpdatePending = true;

    await renderHook(() => useAppUpdates());
    await emitAppState('active');

    expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    expect(listeners).toHaveLength(0);
  });

  test('reloads immediately when a startup download becomes pending', async () => {
    mockUpdates.isUpdatePending = true;

    await renderHook(() => useAppUpdates());
    await flushPromises();

    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('checks, fetches, and reloads immediately when returning to the foreground', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: true,
      isRollBackToEmbedded: false,
    });

    const { unmount } = await renderHook(() => useAppUpdates());
    await emitAppState('background');
    await emitAppState('active');

    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);

    await unmount();
    expect(listeners).toHaveLength(0);
  });

  test('applies rollback-to-embedded directives on foreground resume', async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: false,
      isRollBackToEmbedded: true,
    });
    mockUpdates.fetchUpdateAsync.mockResolvedValue({
      isNew: false,
      isRollBackToEmbedded: true,
    });

    await renderHook(() => useAppUpdates());
    await emitAppState('active');

    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('waits to reload while a trip is active and reloads as soon as the trip ends', async () => {
    useTripStore.getState().begin(activeTrip());
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: true,
      isRollBackToEmbedded: false,
    });

    await renderHook(() => useAppUpdates());
    await emitAppState('active');

    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();

    await act(async () => {
      useTripStore.getState().clear();
      await Promise.resolve();
    });

    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  test('ignores network and update errors without throwing', async () => {
    mockUpdates.checkForUpdateAsync.mockRejectedValue(new Error('offline'));

    await renderHook(() => useAppUpdates());
    await emitAppState('active');

    expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
  });
});
