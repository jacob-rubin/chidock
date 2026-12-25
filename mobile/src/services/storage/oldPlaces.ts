import AsyncStorage from '@react-native-async-storage/async-storage';

/** Beta builds saved Apple's names, addresses and coordinates here, which its terms don't allow. */
const OLD_KEYS = ['chidock.commutes.v1', 'chidock.recentPlaces.v1'];

export async function deleteOldPlaces(): Promise<void> {
  await AsyncStorage.multiRemove(OLD_KEYS).catch(() => undefined);
}
