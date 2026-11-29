import { Linking } from 'react-native';
import { appleMapsDirectionsUrl, openAppleMaps, TravelMode } from '../../src/handoff/appleMaps';

const NAVY_PIER = { lat: 41.8916, lng: -87.6094 };
const LOOP = { lat: 41.8781, lng: -87.6298 };

test('walking directions from the current location omit the source', () => {
  expect(appleMapsDirectionsUrl({ destination: NAVY_PIER, mode: TravelMode.Walking })).toBe(
    'https://maps.apple.com/directions?destination=41.891600%2C-87.609400&mode=walking',
  );
});

test('cycling directions between two points include the source first', () => {
  expect(
    appleMapsDirectionsUrl({ source: LOOP, destination: NAVY_PIER, mode: TravelMode.Cycling }),
  ).toBe(
    'https://maps.apple.com/directions?source=41.878100%2C-87.629800&destination=41.891600%2C-87.609400&mode=cycling',
  );
});

test('general directions omit the mode', () => {
  expect(appleMapsDirectionsUrl({ destination: { lat: 41.8, lng: -87.94 } })).toBe(
    'https://maps.apple.com/directions?destination=41.800000%2C-87.940000',
  );
});

test('openAppleMaps opens the link', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const url = appleMapsDirectionsUrl({ destination: NAVY_PIER });

  await openAppleMaps(url);

  expect(openURL).toHaveBeenCalledWith(url);
});
