import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, ButtonKind } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { colors } from '@/theme/colors';

const styleOf = (name: string) => screen.getByRole('button', { name }).props.buttonStyle;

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

test('a Button that stands alone is glass', async () => {
  await render(
    <>
      <Button label="Save commute" onPress={jest.fn()} />
      <Button kind={ButtonKind.Secondary} label="Skip" onPress={jest.fn()} />
    </>,
  );

  expect(styleOf('Save commute')).toBe('glassProminent');
  expect(styleOf('Skip')).toBe('glass');
});

test('a Button in a glass panel is solid', async () => {
  await render(
    <Panel>
      <Button label="Start trip" onPress={jest.fn()} />
      <Button kind={ButtonKind.Secondary} label="Skip" onPress={jest.fn()} />
      <Button kind={ButtonKind.Text} label="Not now" onPress={jest.fn()} />
    </Panel>,
  );

  expect(styleOf('Start trip')).toBe('borderedProminent');
  expect(styleOf('Skip')).toBe('bordered');
  expect(styleOf('Not now')).toBe('borderless');
});

test('a secondary Button in a glass panel is gray, not the system blue', async () => {
  await render(
    <Panel>
      <Button kind={ButtonKind.Secondary} label="Skip" onPress={jest.fn()} />
    </Panel>,
  );

  expect(screen.getByRole('button', { name: 'Skip' }).props.tint).toBe(colors.textPrimary);
});

test('Button keeps its label on one line', async () => {
  await render(<Button label="Unlock in Divvy" onPress={jest.fn()} />);

  expect(screen.getByText('Unlock in Divvy').props).toMatchObject({
    numberOfLines: 1,
    minimumFontScale: 0.8,
  });
});
