import { act, renderHook } from '@testing-library/react-native';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('settles on the latest value once it stops changing for the delay', async () => {
  const { result, rerender } = await renderHook(
    ({ value }: { value: string }) => useDebouncedValue(value, 300),
    { initialProps: { value: 'U' } },
  );
  expect(result.current).toBe('U');

  await rerender({ value: 'Un' });
  await act(async () => jest.advanceTimersByTime(200));
  await rerender({ value: 'Uni' });
  await act(async () => jest.advanceTimersByTime(200));
  expect(result.current).toBe('U');

  await act(async () => jest.advanceTimersByTime(100));
  expect(result.current).toBe('Uni');
});
