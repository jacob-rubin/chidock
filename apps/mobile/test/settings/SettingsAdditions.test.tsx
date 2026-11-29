import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import SettingsScreen from '../../app/settings';
import { useSnapshotAge } from '../../src/api/snapshotStatus';
import { MAX_COMMUTES } from '../../src/storage/commuteRules';
import { useCommutesStore } from '../../src/storage/commutesStore';
import type { Commute } from '../../src/storage/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../src/api/snapshotStatus', () => ({ useSnapshotAge: jest.fn() }));

const commute: Commute = {
  id: 'c1',
  name: 'Home → Work',
  origin: { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 },
  destination: { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 },
  createdAt: '2026-11-27T12:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSnapshotAge).mockReturnValue({ ageSeconds: 43, stale: false });
  useCommutesStore.setState({ commutes: [commute] });
});

test('"Add commute" opens the commute planner', async () => {
  await render(<SettingsScreen />);

  await fireEvent.press(screen.getByRole('button', { name: 'Add commute' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/plan', params: { purpose: 'commute' } });
});

test('"Add commute" is disabled at the limit', async () => {
  useCommutesStore.setState({
    commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => ({ ...commute, id: `c${i}` })),
  });
  await render(<SettingsScreen />);

  const add = screen.getByRole('button', { name: 'Add commute' });
  expect(add).toBeDisabled();
  await fireEvent.press(add);
  expect(router.push).not.toHaveBeenCalled();
});

test('"Station data" shows the refresh cadence and the data age', async () => {
  await render(<SettingsScreen />);

  expect(screen.getByText('Station data')).toBeOnTheScreen();
  expect(screen.getByText('Refreshed every minute')).toBeOnTheScreen();
  expect(screen.getByText('40 s ago')).toBeOnTheScreen();
});

test('"Station data" shows a dash before anything has loaded', async () => {
  jest.mocked(useSnapshotAge).mockReturnValue(null);
  await render(<SettingsScreen />);

  expect(screen.getByText('—')).toBeOnTheScreen();
});
