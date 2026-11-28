import { createAppConfig } from '../../app.config';

const config = createAppConfig({}, () => false);

test('asks for When In Use location only, with the privacy promise', () => {
  expect(config.plugins ?? []).toContainEqual([
    'expo-location',
    {
      locationWhenInUsePermission:
        "ChiDock uses your location to find bikes near you and follow your trip. It's never stored or logged.",
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      motionUsagePermission: false,
      isIosBackgroundLocationEnabled: false,
    },
  ]);
});

test('declares no background modes', () => {
  expect(config.ios?.infoPlist?.UIBackgroundModes).toBeUndefined();
});
