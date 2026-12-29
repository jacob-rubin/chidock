import { act, renderHook } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import { useMapCamera } from '@/hooks/map/useMapCamera';
import { useHomeScene } from '@/hooks/map/useHomeScene';
import { useRouteScene } from '@/hooks/map/useRouteScene';
import type { Station } from '@/services/api/types';
import { useChicagoLocation, useLocationStore } from '@/stores/locationStore';
import { useMapScene } from '@/stores/mapStore';
import { LOOP, fromMyLocation, okTrip, pickupStation } from '@/test/fixtures/trip';
import { LocationPermission } from '@/types/locationPermission';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

beforeEach(() => {
  useLocationStore.setState({ status: LocationPermission.Granted, position: LOOP });
});

function useHomeMap(stations: Station[]) {
  const location = useChicagoLocation();
  const { camera, recenter } = useMapCamera(location);
  useHomeScene({ stations, camera, minBikes: 2, stale: false, failed: false });
  return recenter;
}

test('late Home updates, recenter and cleanup leave the current route alone', async () => {
  const previous = await renderHook(() => useHomeMap([]));
  jest.mocked(useIsFocused).mockReturnValue(false);
  await previous.rerender({});
  jest.mocked(useIsFocused).mockReturnValue(true);
  await renderHook(() => useRouteScene(okTrip(), fromMyLocation()));
  const route = useMapScene.getState();
  expect(route.routes).toHaveLength(3);

  jest.mocked(useIsFocused).mockReturnValue(false);
  await previous.rerender({});
  expect(useMapScene.getState().routes).toBe(route.routes);
  await act(async () => previous.result.current());
  expect(useMapScene.getState().camera).toBe(route.camera);
  await previous.unmount();
  expect(useMapScene.getState().markers).toBe(route.markers);
});

test('opening a sheet preserves the scene and a nearby refresh preserves a pan', async () => {
  jest.mocked(useIsFocused).mockReturnValue(true);
  const initialProps: { stations: Station[] } = { stations: [] };
  const screen = await renderHook(({ stations }: { stations: Station[] }) => useHomeMap(stations), {
    initialProps,
  });
  const scene = useMapScene.getState();
  jest.mocked(useIsFocused).mockReturnValue(false);
  await screen.rerender(initialProps);
  expect(useMapScene.getState().markers).toBe(scene.markers);
  jest.mocked(useIsFocused).mockReturnValue(true);
  await screen.rerender(initialProps);
  expect(useMapScene.getState().camera).toBe(scene.camera);

  await screen.rerender({ stations: [pickupStation()] });
  expect(useMapScene.getState().markers).toHaveLength(1);
  expect(useMapScene.getState().camera).toBe(scene.camera);
});
