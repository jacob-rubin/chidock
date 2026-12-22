import { act, render, screen } from '@testing-library/react-native';
import MapLayout from '@/app/(map)/_layout';
import { useMapScene } from '@/stores/mapStore';
import { CameraKind } from '@/types/mapTypes';
import { NAVY_PIER } from '@/test/fixtures/trip';

jest.mock('expo-router', () => ({ Slot: () => null }));
jest.mock('@/hooks/useLaunchRouting', () => ({ useLaunchRouting: jest.fn() }));

test('mounts the map at the first resolved center and keeps it across scene changes', async () => {
  await render(<MapLayout />);
  expect(screen.queryByTestId('map-view') === null).toBe(true);
  await act(async () =>
    useMapScene.setState({ camera: { kind: CameraKind.Center, at: NAVY_PIER, spanMeters: 1200 } }),
  );
  const map = screen.getByTestId('map-view');
  expect(map.props.initialRegion.latitude === NAVY_PIER.lat).toBe(true);
  await act(async () => useMapScene.setState({ camera: null }));
  expect(screen.getByTestId('map-view')).toBe(map);
});
