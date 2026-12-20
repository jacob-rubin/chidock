import { Linking } from 'react-native';

/** Divvy's iOS rental link from the station feed; it opens the Lyft/Divvy unlock scanner. */
export const DIVVY_UNLOCK_URL = 'https://chi.lft.to/lastmile_qr_scan';

export async function openDivvy(): Promise<void> {
  await Linking.openURL(DIVVY_UNLOCK_URL).catch(() => undefined);
}
