import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import CommuteEditScreen from '@/app/commute/[id]';
import { useCommutesStore } from '@/stores/commutesStore';
import type { Commute } from '@/types/commuteTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

const homeToWork: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Home', detail: 'West Loop', ...LOOP },
  destination: { label: 'Work', detail: 'River North', ...NAVY_PIER },
  createdAt: '2026-11-27T12:00:00.000Z',
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useCommutesStore.setState({ commutes: [homeToWork] });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'c1' });
});

const nameField = () => screen.getByLabelText('Commute name');
const saveButton = () => screen.getByRole('button', { name: 'Save' });

test('shows the commute with its name prefilled and Save disabled until it changes', async () => {
  await render(<CommuteEditScreen />);
  expect(screen.getAllByTestId('map-marker')).toHaveLength(2);

  expect(screen.getByText('Edit commute')).toBeOnTheScreen();
  expect(nameField()).toHaveDisplayValue('Home → Work');
  expect(screen.getByText('Home to Work')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('saves a new name and closes', async () => {
  await render(<CommuteEditScreen />);

  await fireEvent.changeText(nameField(), '  Weekday ride ');
  expect(saveButton()).toBeEnabled();
  await fireEvent.press(saveButton());

  expect(useCommutesStore.getState().commutes[0]?.name).toBe('Weekday ride');
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('Save is solid on the glass sheet', async () => {
  await render(<CommuteEditScreen />);

  expect(saveButton().props.buttonStyle).toBe('borderedProminent');
});

test('an empty name disables Save and says "Enter a name"', async () => {
  await render(<CommuteEditScreen />);

  await fireEvent.changeText(nameField(), '   ');

  expect(screen.getByText('Enter a name')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('a name over 40 characters disables Save', async () => {
  await render(<CommuteEditScreen />);

  await fireEvent.changeText(nameField(), 'a'.repeat(41));

  expect(screen.getByText('Use 40 characters or fewer')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('deletes the commute after confirming, then closes', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await render(<CommuteEditScreen />);

  await fireEvent.press(screen.getByRole('button', { name: 'Delete commute' }));

  expect(alert).toHaveBeenCalledTimes(1);
  const [title, , buttons] = alert.mock.calls[0] ?? [];
  expect(title).toBe('Delete Home → Work?');
  expect(buttons?.map(({ text, style }: AlertButton) => [text, style])).toEqual([
    ['Cancel', 'cancel'],
    ['Delete', 'destructive'],
  ]);
  expect(useCommutesStore.getState().commutes).toHaveLength(1);

  const destructive = buttons?.find(({ style }: AlertButton) => style === 'destructive');
  await act(async () => destructive?.onPress?.());

  expect(useCommutesStore.getState().commutes).toEqual([]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('an unknown commute closes the sheet', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'missing' });
  await render(<CommuteEditScreen />);

  expect(router.back).toHaveBeenCalledTimes(1);
});
