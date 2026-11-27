import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'ChiDock',
  slug: 'chidock',
  scheme: 'chidock',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#1C1F25',
  platforms: ['ios'],
  ios: {
    bundleIdentifier: 'com.jacobrubin.chidock',
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  plugins: ['expo-router', ['expo-build-properties', { ios: { deploymentTarget: '18.4' } }]],
  experiments: {
    typedRoutes: true,
  },
};

export default config;
