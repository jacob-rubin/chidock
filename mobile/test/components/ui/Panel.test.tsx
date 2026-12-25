import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Panel } from '@/components/ui/Panel';
import { useMapCover } from '@/stores/mapCoverStore';
import { layout } from '@/theme/layout';

beforeEach(() => useMapCover.setState(useMapCover.getInitialState()));

const covered = () => [...useMapCover.getState().covers.values()];

test('tells the map how much of its bottom edge the panel hides, until the panel leaves', async () => {
  const { unmount } = await render(
    <Panel testID="panel">
      <Text>Stations</Text>
    </Panel>,
  );
  await fireEvent(screen.getByTestId('panel'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 370, height: 300 } },
  });
  expect(covered()).toEqual([300 + layout.panelInset]);

  await unmount();
  expect(covered()).toEqual([]);
});
