import { act, renderHook } from '@testing-library/react-native';
import { Keyboard, LayoutAnimation, type KeyboardEvent } from 'react-native';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';

const metrics = { screenX: 0, screenY: 508, width: 390, height: 336 };
const event = { duration: 0, easing: 'keyboard', endCoordinates: metrics } as KeyboardEvent;
const listeners = new Map<string, (event: KeyboardEvent) => void>();

beforeEach(() => {
  listeners.clear();
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    listeners.set(name, listener);
    return { remove: () => listeners.delete(name) } as unknown as ReturnType<
      typeof Keyboard.addListener
    >;
  });
});

afterEach(() => jest.restoreAllMocks());

test('starts at the height of a keyboard that is already open', async () => {
  jest.mocked(Keyboard.metrics).mockReturnValue(metrics);
  const { result } = await renderHook(() => useKeyboardHeight());
  expect(result.current).toBe(336);
});

test('follows the keyboard as it opens and closes', async () => {
  const { result, unmount } = await renderHook(() => useKeyboardHeight());
  expect(result.current).toBe(0);

  await act(async () => listeners.get('keyboardWillShow')?.(event));
  expect(result.current).toBe(336);
  await act(async () => listeners.get('keyboardWillHide')?.(event));
  expect(result.current).toBe(0);

  await unmount();
  expect(listeners.size).toBe(0);
});

test('animates only a change in height, so no animation is left over for the next layout', async () => {
  const configureNext = jest.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {});
  const animated = { ...event, duration: 250 } as KeyboardEvent;
  await renderHook(() => useKeyboardHeight());

  await act(async () => listeners.get('keyboardWillShow')?.(animated));
  expect(configureNext).toHaveBeenCalledTimes(1);
  await act(async () => listeners.get('keyboardWillShow')?.(animated));
  expect(configureNext).toHaveBeenCalledTimes(1);
});
