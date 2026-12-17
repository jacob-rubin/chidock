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
