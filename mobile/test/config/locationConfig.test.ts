import { createAppConfig } from '@/app.config';

const config = createAppConfig({}, () => false);

test('asks for When In Use location only, and says where it goes', () => {
  expect(config.plugins ?? []).toContainEqual([
    'expo-location',
    {
      locationWhenInUsePermission:
        "ChiDock uses your location to find bikes and docks, plan routes and follow your trip while the app is open. It is sent to ChiDock's server and Apple Maps.",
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
