import { renderHook } from '@testing-library/react-native';
import { useRouteScene } from '@/hooks/map/useRouteScene';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { MarkerKind } from '@/types/mapTypes';
import { DROPOFF_AT, fromMyLocation, NAVY_PIER, okTrip, PICKUP_AT } from '@/test/fixtures/trip';
import { IconName } from '@/components/ui/Icon';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));

beforeEach(() => {
  useMapScene.setState(EMPTY_SCENE);
});

test('omits pickup and dropoff pins when the trip has no stations', async () => {
  await renderHook(() => useRouteScene(okTrip({ pickup: null, dropoff: null }), fromMyLocation()));

  expect(useMapScene.getState().markers).toEqual([
    { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER, icon: IconName.Work },
  ]);
});

test('keeps the dropoff pin when the trip has no pickup', async () => {
  await renderHook(() => useRouteScene(okTrip({ pickup: null }), fromMyLocation()));

  expect(useMapScene.getState().markers).toEqual([
    { kind: MarkerKind.Dropoff, id: 'dropoff-1', at: DROPOFF_AT },
    { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER, icon: IconName.Work },
  ]);
});

test('keeps the pickup pin when the trip has no dropoff', async () => {
  await renderHook(() => useRouteScene(okTrip({ dropoff: null }), fromMyLocation()));

  expect(useMapScene.getState().markers).toEqual([
    { kind: MarkerKind.Pickup, id: 'pickup-1', at: PICKUP_AT },
    { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER, icon: IconName.Work },
  ]);
});
