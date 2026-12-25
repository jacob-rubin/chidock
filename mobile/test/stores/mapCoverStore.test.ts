import { act, renderHook } from '@testing-library/react-native';
import { useCoveredBottom, useMapCover } from '@/stores/mapCoverStore';

const home = Symbol('home');
const welcome = Symbol('welcome');

beforeEach(() => useMapCover.setState(useMapCover.getInitialState()));

test('reports the tallest cover and returns to the one beneath when it leaves', async () => {
  const { result } = await renderHook(() => useCoveredBottom());
  expect(result.current).toBe(0);

  await act(async () => {
    useMapCover.getState().cover(home, 100);
    useMapCover.getState().cover(welcome, 420);
  });
  expect(result.current).toBe(420);

  await act(async () => useMapCover.getState().uncover(welcome));
  expect(result.current).toBe(100);

  await act(async () => useMapCover.getState().uncover(home));
  expect(result.current).toBe(0);
});
