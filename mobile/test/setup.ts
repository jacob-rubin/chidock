// Native maps and location do not run under Jest. These stand-ins keep their props so tests can
// assert markers, polylines, and camera calls.

jest.mock('react-native-maps', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');

  class MockMapView extends React.Component<Record<string, unknown>> {
    static latest: MockMapView | null = null;

    animateCamera = jest.fn();
    animateToRegion = jest.fn();
    fitToCoordinates = jest.fn();

    override componentDidMount() {
      MockMapView.latest = this;
    }

    override render() {
      return React.createElement(View, { testID: 'map-view', ...this.props });
    }
  }

  const host = (testID: string) =>
    function MockMapChild(props: Record<string, unknown>) {
      return React.createElement(View, { testID, ...props });
    };

  return {
    __esModule: true,
    default: MockMapView,
    Marker: host('map-marker'),
    Polyline: host('map-polyline'),
  };
});

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, BestForNavigation: 6 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  watchPositionAsync: jest.fn(async () => ({ remove: jest.fn() })),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
}));

jest.mock('@react-native-firebase/app-check', () => ({
  ReactNativeFirebaseAppCheckProvider: jest.fn(() => ({ configure: jest.fn() })),
  initializeAppCheck: jest.fn(() => ({})),
  getToken: jest.fn(async () => ({ token: 'test-app-check-token', expireTimeMillis: 0 })),
}));

jest.mock('@expo/ui/swift-ui', () => jest.requireActual('./mocks/swiftUi'));
jest.mock(
  '@expo/ui/swift-ui/modifiers',
  () => jest.requireActual<typeof import('./mocks/swiftUi')>('./mocks/swiftUi').modifiersMock,
);

jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GlassView: View };
});

jest.mock('expo-updates', () => ({
  isEnabled: false,
  useUpdates: jest.fn(() => ({
    currentlyRunning: {
      isEmbeddedLaunch: true,
      isEmergencyLaunch: false,
      emergencyLaunchReason: null,
    },
    isStartupProcedureRunning: false,
    isUpdateAvailable: false,
    isUpdatePending: false,
    isChecking: false,
    isDownloading: false,
    isRestarting: false,
    restartCount: 0,
  })),
  checkForUpdateAsync: jest.fn(async () => ({
    isAvailable: false,
    isRollBackToEmbedded: false,
  })),
  fetchUpdateAsync: jest.fn(async () => ({
    isNew: false,
    isRollBackToEmbedded: false,
  })),
  reloadAsync: jest.fn(async () => undefined),
}));

// Jest does not run Metro, so compile Tailwind once and hand the rules to NativeWind.
// Register the views we style.
const { cssInterop } = require('nativewind') as typeof import('nativewind');
const reactNative = require('react-native') as typeof import('react-native');
cssInterop(reactNative.View, { className: 'style' });
cssInterop(reactNative.Text, { className: 'style' });
cssInterop(reactNative.Pressable, { className: 'style' });
cssInterop(reactNative.Image, { className: 'style' });
cssInterop(reactNative.ScrollView, {
  className: 'style',
  contentContainerClassName: 'contentContainerStyle',
});
cssInterop(reactNative.TextInput, {
  className: { target: 'style', nativeStyleToProp: { textAlign: true } },
});
require('../src/theme/interop');
const { execFileSync } = require('node:child_process') as typeof import('node:child_process');
const { cssToReactNativeRuntime } = require('react-native-css-interop/css-to-rn') as {
  cssToReactNativeRuntime: (css: string, options: Record<string, unknown>) => unknown;
};
const { injectData } = require('react-native-css-interop/dist/runtime/native/styles') as {
  injectData: (data: unknown) => void;
};

const css = execFileSync(process.execPath, [require.resolve('./compile-nativewind.cjs')], {
  encoding: 'utf8',
});
injectData(
  cssToReactNativeRuntime(css, {
    ignorePropertyWarningRegex: ['^--tw-'],
    grouping: ['^group(/.*)?'],
  }),
);
