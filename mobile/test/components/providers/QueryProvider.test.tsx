import { focusManager, useQueryClient } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryProvider } from '@/components/providers/QueryProvider';

afterEach(() => {
  jest.restoreAllMocks();
});

test('provides a QueryClient and forwards foreground changes until unmount', async () => {
  const remove = jest.fn();
  let onChange: (state: AppStateStatus) => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    onChange = listener as typeof onChange;
    return { remove };
  });
  const focus = jest.spyOn(focusManager, 'setFocused').mockImplementation(() => undefined);

  const { result, unmount } = await renderHook(() => useQueryClient(), { wrapper: QueryProvider });
  expect(result.current).toBeDefined();
  onChange('background');
  expect(focus).toHaveBeenLastCalledWith(false);
  onChange('active');
  expect(focus).toHaveBeenLastCalledWith(true);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});
