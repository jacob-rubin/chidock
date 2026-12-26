import { fireEvent, render, screen } from '@testing-library/react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapBottomOverlay } from '@/components/map/MapBottomOverlay';
import { useMapOverlay } from '@/stores/mapStore';

test('reports its height above the safe area and clears it when removed', async () => {
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 20, bottom: 34, left: 0, right: 0 });
  const { unmount } = await render(<MapBottomOverlay testID="overlay" />);
  const overlay = screen.getByTestId('overlay');
  expect(overlay).toHaveStyle({ paddingBottom: 42 });
  expect(overlay).toHaveProp('pointerEvents', 'box-none');

  await fireEvent(overlay, 'layout', { nativeEvent: { layout: { height: 342 } } });
  expect(useMapOverlay.getState().height).toBe(308);

  await unmount();
  expect(useMapOverlay.getState().height).toBe(0);
});
