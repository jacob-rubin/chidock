import AsyncStorage from '@react-native-async-storage/async-storage';
import { deleteOldPlaces } from '@/services/storage/oldPlaces';
import { COMMUTES_KEY } from '@/stores/commutesStore';
import { RECENT_PLACES_KEY } from '@/stores/recentPlacesStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

test("deletes the places saved with Apple's details and keeps everything else", async () => {
  await AsyncStorage.multiSet([
    ['chidock.commutes.v1', 'old'],
    ['chidock.recentPlaces.v1', 'old'],
    ['chidock.settings.v1', 'settings'],
    [COMMUTES_KEY, 'new'],
    [RECENT_PLACES_KEY, 'new'],
  ]);
  await deleteOldPlaces();
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(
    [COMMUTES_KEY, RECENT_PLACES_KEY, 'chidock.settings.v1'].sort(),
  );
});

test('ignores storage that cannot be reached', async () => {
  jest.spyOn(AsyncStorage, 'multiRemove').mockRejectedValueOnce(new Error('disk'));
  await expect(deleteOldPlaces()).resolves.toBeUndefined();
});
