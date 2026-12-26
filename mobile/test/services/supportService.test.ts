import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Linking } from 'react-native';
import {
  openPrivacyPolicy,
  openSupport,
  PRIVACY_POLICY_URL,
  SUPPORT_EMAIL,
  SUPPORT_URL,
} from '@/services/supportService';

const SITE_URL = 'https://jacob-rubin.github.io/chidock/';

function sitePage(url: string): string {
  return path.join(__dirname, '../../../site', url.replace(SITE_URL, ''), 'index.html');
}

afterEach(() => jest.restoreAllMocks());

test.each([
  ['privacy policy', openPrivacyPolicy, PRIVACY_POLICY_URL],
  ['support page', openSupport, SUPPORT_URL],
])('opens the %s, which the site has and which shows the contact email', async (_, open, url) => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

  await open();

  expect(openURL).toHaveBeenCalledWith(url);
  expect(url.startsWith(SITE_URL)).toBe(true);
  expect(existsSync(sitePage(url))).toBe(true);
  expect(readFileSync(sitePage(url), 'utf8')).toContain(`mailto:${SUPPORT_EMAIL}`);
});

test('a browser that cannot open does not crash the app', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));

  await expect(openPrivacyPolicy()).resolves.toBeUndefined();
  await expect(openSupport()).resolves.toBeUndefined();
});
