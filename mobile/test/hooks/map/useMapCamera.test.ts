import { act, renderHook } from '@testing-library/react-native';
import { useMapCamera } from '@/hooks/map/useMapCamera';
import { useChicagoLocation, useLocationStore } from '@/stores/locationStore';
import { LOOP } from '@/test/fixtures/trip';
import { LocationPermission } from '@/types/locationPermission';

beforeEach(() => {
  jest.useFakeTimers();
  useLocationStore.setState(useLocationStore.getInitialState());
});

afterEach(() => {
  jest.useRealTimers();
});

test('each foreground session gets a fresh second to find the rider after permission resolves', async () => {
  const { result } = await renderHook(() => {
    const location = useChicagoLocation();
    return useMapCamera(location);
  });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(result.current.camera).toBeNull();
  expect(result.current.nearbyCenter).toBeNull();

  await act(async () => useLocationStore.getState().setPermission(LocationPermission.Granted));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(result.current.camera?.at).toEqual(LOOP);
  expect(result.current.nearbyCenter).toEqual(LOOP);

  await act(async () => useLocationStore.setState(useLocationStore.getInitialState()));
  await act(async () => useLocationStore.getState().setPermission(LocationPermission.Granted));
  await act(async () => jest.advanceTimersByTimeAsync(999));
  expect(result.current.camera).toBeNull();
  expect(result.current.nearbyCenter).toBeNull();
});
