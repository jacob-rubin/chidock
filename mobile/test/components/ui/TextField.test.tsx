import { fireEvent, render, screen } from '@testing-library/react-native';
import { TextField } from '@/components/ui/TextField';

const field = () => screen.getByLabelText('Place');

const fieldWith = (value: string, onChangeText = jest.fn()) => (
  <TextField
    accessibilityLabel="Place"
    height={42}
    returnKey="search"
    value={value}
    onChangeText={onChangeText}
  />
);

test('shows a value set by the app, such as a chosen place', async () => {
  const view = await render(fieldWith('nav'));
  await view.rerender(fieldWith('Navy Pier'));

  expect(field()).toHaveDisplayValue('Navy Pier');
});

test('a late echo of typed text does not undo newer typing', async () => {
  const onChangeText = jest.fn();
  const view = await render(fieldWith('', onChangeText));
  await fireEvent.changeText(field(), 'n');
  await fireEvent.changeText(field(), 'na');
  await view.rerender(fieldWith('n', onChangeText));

  expect(field()).toHaveDisplayValue('na');
});
