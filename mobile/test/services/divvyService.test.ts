import { Linking } from 'react-native';
import { DIVVY_UNLOCK_URL, openDivvy } from '@/services/divvyService';

afterEach(() => jest.restoreAllMocks());

test('opens the Divvy unlock scanner link from the station feed', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

  await openDivvy();

  expect(DIVVY_UNLOCK_URL).toBe('https://chi.lft.to/lastmile_qr_scan');
  expect(openURL).toHaveBeenCalledWith('https://chi.lft.to/lastmile_qr_scan');
});

test('a failed launch reaches the trip screen', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));

  await expect(openDivvy()).rejects.toThrow('no handler');
});
