import { Linking } from 'react-native';

// GitHub Pages serves these from site/, so they stay up when the API is down.
const SITE_URL = 'https://jacob-rubin.github.io/chidock';
export const PRIVACY_POLICY_URL = `${SITE_URL}/privacy/`;
export const SUPPORT_URL = `${SITE_URL}/support/`;
export const SUPPORT_EMAIL = 'jacob.rubin18@gmail.com';

async function openPage(url: string): Promise<void> {
  await Linking.openURL(url).catch(() => undefined);
}

export const openPrivacyPolicy = (): Promise<void> => openPage(PRIVACY_POLICY_URL);
export const openSupport = (): Promise<void> => openPage(SUPPORT_URL);
