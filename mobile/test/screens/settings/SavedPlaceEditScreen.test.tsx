import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import SavedPlaceEditScreen from '@/app/saved-place/[id]';
import { useSavedPlacesStore } from '@/stores/savedPlacesStore';
import type { SavedDestination } from '@/types/savedPlaceTypes';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

const savedWork: SavedDestination = {
  id: 'sp-1',
  name: 'Work',
  place: { label: '433 W Van Buren St', detail: 'River North', ...NAVY_PIER },
  createdAt: '2026-12-31T12:00:00.000Z',
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useSavedPlacesStore.setState({ savedPlaces: [savedWork] });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'sp-1' });
});

const nameField = () => screen.getByLabelText('Saved place name');
const saveButton = () => screen.getByRole('button', { name: 'Save' });

test('shows the saved place with its name prefilled and Save disabled until it changes', async () => {
  await render(<SavedPlaceEditScreen />);

  expect(screen.getByText('Edit saved place')).toBeOnTheScreen();
  expect(nameField()).toHaveDisplayValue('Work');
  expect(screen.getByText('433 W Van Buren St · River North')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('saves a new name and closes', async () => {
  await render(<SavedPlaceEditScreen />);

  await fireEvent.changeText(nameField(), '  Office ');
  expect(saveButton()).toBeEnabled();
  await fireEvent.press(saveButton());

  expect(useSavedPlacesStore.getState().savedPlaces[0]?.name).toBe('Office');
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('Save is solid on the glass sheet', async () => {
  await render(<SavedPlaceEditScreen />);

  expect(saveButton().props.buttonStyle).toBe('borderedProminent');
});

test('an empty name disables Save and says "Enter a name"', async () => {
  await render(<SavedPlaceEditScreen />);

  await fireEvent.changeText(nameField(), '   ');

  expect(screen.getByText('Enter a name')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('a name over 40 characters disables Save', async () => {
  await render(<SavedPlaceEditScreen />);

  await fireEvent.changeText(nameField(), 'a'.repeat(41));

  expect(screen.getByText('Use 40 characters or fewer')).toBeOnTheScreen();
  expect(saveButton()).toBeDisabled();
});

test('deletes the saved place after confirming, then closes', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  await render(<SavedPlaceEditScreen />);

  await fireEvent.press(screen.getByRole('button', { name: 'Delete saved place' }));

  expect(alert).toHaveBeenCalledTimes(1);
  const [title, , buttons] = alert.mock.calls[0] ?? [];
  expect(title).toBe('Delete Work?');
  expect(buttons?.map(({ text, style }: AlertButton) => [text, style])).toEqual([
    ['Cancel', 'cancel'],
    ['Delete', 'destructive'],
  ]);
  expect(useSavedPlacesStore.getState().savedPlaces).toHaveLength(1);

  const destructive = buttons?.find(({ style }: AlertButton) => style === 'destructive');
  await act(async () => destructive?.onPress?.());

  expect(useSavedPlacesStore.getState().savedPlaces).toEqual([]);
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('an unknown saved place closes the sheet', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'missing' });
  await render(<SavedPlaceEditScreen />);

  expect(router.back).toHaveBeenCalledTimes(1);
});
