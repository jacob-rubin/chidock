import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/components/ui/Button';

test('Button calls onPress once when pressed', async () => {
  const onPress = jest.fn();
  await render(<Button label="Start trip" onPress={onPress} />);
  const button = screen.queryByRole('button', { name: 'Start trip' });

  expect(button).not.toBeNull();
  if (button) {
    await fireEvent.press(button);
  }
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a disabled Button ignores presses', async () => {
  const onPress = jest.fn();
  await render(<Button label="Start trip" onPress={onPress} disabled />);
  const button = screen.queryByRole('button', { name: 'Start trip' });

  expect(button).not.toBeNull();
  if (button) {
    await fireEvent.press(button);
  }
  expect(onPress).not.toHaveBeenCalled();
});
