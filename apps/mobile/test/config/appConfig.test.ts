import config from '../../app.config';

describe('Expo app config', () => {
  test('uses the Firebase-registered iOS bundle identifier', () => {
    expect(config.ios?.bundleIdentifier).toBe('com.jacobrubin.chidock');
  });

  test('is dark-only and iOS-only', () => {
    expect(config.userInterfaceStyle).toBe('dark');
    expect(config.platforms).toEqual(['ios']);
  });

  test('sets the iOS deployment target for Apple Maps cycling URLs', () => {
    expect(config.plugins ?? []).toContainEqual([
      'expo-build-properties',
      { ios: { deploymentTarget: '18.4' } },
    ]);
  });
});
