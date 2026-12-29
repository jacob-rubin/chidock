import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Panel } from '@/components/ui/Panel';
import { useMapScene } from '@/stores/mapStore';

const layoutOf = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
});

beforeEach(() => useMapScene.setState({ bottomInset: 0 }));

test('a panel sits 8pt above the screen bottom and reserves its height on the map', async () => {
  const onLayout = jest.fn();
  const { unmount } = await render(
    <SafeAreaInsetsContext.Provider value={{ top: 59, right: 0, bottom: 34, left: 0 }}>
      <Panel testID="panel" onLayout={onLayout}>
        <Text>Card</Text>
      </Panel>
    </SafeAreaInsetsContext.Provider>,
  );
  const panel = screen.getByTestId('panel');
  expect(panel).toHaveStyle({ bottom: 8 });

  await fireEvent(panel, 'layout', layoutOf(200));
  expect(useMapScene.getState().bottomInset).toBe(208);
  expect(onLayout).toHaveBeenCalledWith(layoutOf(200));

  await fireEvent(panel, 'layout', layoutOf(0));
  expect(useMapScene.getState().bottomInset).toBe(0);

  await fireEvent(panel, 'layout', layoutOf(200));
  await unmount();
  expect(useMapScene.getState().bottomInset).toBe(0);
});
