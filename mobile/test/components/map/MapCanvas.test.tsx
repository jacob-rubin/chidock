import { useLocationStore } from '@/stores/locationStore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { MapCanvas } from '@/components/map/MapCanvas';
import { CameraKind, MarkerKind, MarkerTone, RouteState, RouteStyle } from '@/types/mapTypes';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';

interface MockMap {
  animateToRegion: jest.Mock;
  fitToCoordinates: jest.Mock;
}

const latestMap = (): MockMap => jest.requireMock('react-native-maps').default.latest;

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

beforeEach(() => {
  jest.clearAllMocks();
  useLocationStore.setState(useLocationStore.getInitialState());
  useMapScene.setState(EMPTY_SCENE);
});

test('draws a dark Apple Map without compass, pitch, or toolbar', async () => {
  await render(
    <>
      <LocationBinder />
      <MapCanvas />
    </>,
  );

  expect(screen.getByTestId('map-view').props).toMatchObject({
    userInterfaceStyle: 'dark',
    showsCompass: false,
    pitchEnabled: false,
    toolbarEnabled: false,
    showsUserLocation: false,
  });
});

test('shows the user location once location is granted', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  await render(
    <>
      <LocationBinder />
      <MapCanvas />
    </>,
  );

  await waitFor(() => expect(screen.getByTestId('map-view')).toHaveProp('showsUserLocation', true));
});

test('renders scene markers, routes, and route labels', async () => {
  useMapScene.setState({
    markers: [
      { kind: MarkerKind.NearbyStation, id: 's1', at: LOOP, count: 8, tone: MarkerTone.Normal },
      { kind: MarkerKind.Destination, id: 'dest', at: NAVY_PIER },
    ],
    routes: [
      {
        id: 'ride',
        style: RouteStyle.Ride,
        state: RouteState.Active,
        points: [LOOP, NAVY_PIER],
        label: '9 min',
      },
    ],
  });
  await render(
    <>
      <LocationBinder />
      <MapCanvas />
    </>,
  );

  expect(screen.getByText('8')).toBeOnTheScreen();
  expect(screen.getByTestId('destination-marker')).toBeOnTheScreen();
  expect(screen.getAllByTestId('map-polyline')).toHaveLength(2);
  expect(screen.getByText('9 min')).toBeOnTheScreen();
  expect(screen.getAllByTestId('map-marker').map((marker) => marker.props.coordinate)).toEqual([
    // The label sits halfway along the ride.
    { latitude: expect.closeTo(41.8849, 4), longitude: expect.closeTo(-87.6192, 4) },
    { latitude: LOOP.lat, longitude: LOOP.lng },
    { latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng },
  ]);
});

test('dims the map when the scene asks', async () => {
  await render(
    <>
      <LocationBinder />
      <MapCanvas />
    </>,
  );
  expect(screen.queryByTestId('map-dim')).toBeNull();

  await act(async () => useMapScene.setState({ dimmed: true }));
  expect(screen.getByTestId('map-dim')).toHaveStyle({ backgroundColor: 'rgba(0,0,0,0.4)' });
});

test('applies the latest rider camera when the native map is ready', async () => {
  await render(<MapCanvas />);
  const camera = { kind: CameraKind.Center, at: NAVY_PIER, spanMeters: 1200 } as const;
  await act(async () => useMapScene.setState({ camera }));
  expect(latestMap().animateToRegion).not.toHaveBeenCalled();
  const view = screen.getByTestId('map-view');
  expect(view.props.initialRegion.latitude === NAVY_PIER.lat).toBe(true);
  await fireEvent(view, 'mapReady');
  expect(latestMap().animateToRegion).toHaveBeenCalledWith(
    expect.objectContaining({ latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng }),
    0,
  );
  await act(async () => useMapScene.setState({ markers: [] }));
  expect(latestMap().animateToRegion).toHaveBeenCalledTimes(1);
});

test('moves the camera when the scene camera changes', async () => {
  await render(
    <>
      <LocationBinder />
      <MapCanvas />
    </>,
  );

  await fireEvent(screen.getByTestId('map-view'), 'mapReady');
  await act(async () =>
    useMapScene.setState({ camera: { kind: CameraKind.Center, at: LOOP, spanMeters: 1200 } }),
  );
  expect(latestMap().animateToRegion).toHaveBeenCalledWith(
    expect.objectContaining({ latitude: LOOP.lat, longitude: LOOP.lng }),
    expect.any(Number),
  );

  const padding = { top: 120, right: 40, bottom: 360, left: 40 };
  await act(async () =>
    useMapScene.setState({
      camera: { kind: CameraKind.Fit, points: [LOOP, NAVY_PIER], padding },
    }),
  );
  expect(latestMap().fitToCoordinates).toHaveBeenCalledWith(
    [
      { latitude: LOOP.lat, longitude: LOOP.lng },
      { latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng },
    ],
    { edgePadding: padding, animated: true },
  );
});
