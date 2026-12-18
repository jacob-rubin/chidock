import { Linking } from 'react-native';
import { openAppleMaps, TravelMode } from '@/services/appleMapsService';

const NAVY_PIER = { lat: 41.8916, lng: -87.6094 };
const LOOP = { lat: 41.8781, lng: -87.6298 };

function openedUrl(request: Parameters<typeof openAppleMaps>[0]): Promise<string> {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  return openAppleMaps(request).then(() => {
    const url = openURL.mock.calls.at(-1)?.[0];
    if (typeof url !== 'string') {
      throw new Error('Apple Maps was not opened');
    }
    return url;
  });
}

test('walking directions from the current location omit the source', async () => {
  await expect(openedUrl({ destination: NAVY_PIER, mode: TravelMode.Walking })).resolves.toBe(
    'https://maps.apple.com/directions?destination=41.891600%2C-87.609400&mode=walking',
  );
});

test('cycling directions between two points include the source first', async () => {
  await expect(
    openedUrl({ source: LOOP, destination: NAVY_PIER, mode: TravelMode.Cycling }),
  ).resolves.toBe(
    'https://maps.apple.com/directions?source=41.878100%2C-87.629800&destination=41.891600%2C-87.609400&mode=cycling',
  );
});

test('general directions omit the mode', async () => {
  await expect(openedUrl({ destination: { lat: 41.8, lng: -87.94 } })).resolves.toBe(
    'https://maps.apple.com/directions?destination=41.800000%2C-87.940000',
  );
});
