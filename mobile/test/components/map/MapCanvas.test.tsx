import type { LatLng } from '@chidock/shared/mobile';
import { useLocationStore } from '@/stores/locationStore';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import { MapCanvas } from '@/components/map/MapCanvas';
import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  PillSide,
  RouteState,
  RouteStyle,
} from '@/types/mapTypes';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { layout } from '@/theme/layout';

interface MockMap {
  animateToRegion: jest.Mock;
  fitToCoordinates: jest.Mock;
}

const latestMap = (): MockMap => jest.requireMock('react-native-maps').default.latest;

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };
const padding = { top: 120, right: 40, bottom: 360, left: 40 };

function centerOn(at: LatLng) {
  return { kind: CameraKind.Center, at, spanMeters: 1200 } as const;
}

beforeEach(() => {
  jest.clearAllMocks();
  useLocationStore.setState(useLocationStore.getInitialState());
  useMapScene.setState({
    ...EMPTY_SCENE,
    camera: centerOn(LOOP),
    bottomInset: 0,
    selectedNearbyStationId: null,
  });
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
      {
        kind: MarkerKind.NearbyStation,
        id: 's1',
        at: LOOP,
        count: 8,
        ebikes: 3,
        tone: MarkerTone.Normal,
      },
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

  expect(screen.getByText('5')).toBeOnTheScreen();
  expect(screen.getByText('3')).toBeOnTheScreen();
  expect(screen.getByLabelText('bolt')).toBeOnTheScreen();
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

test('shows the classic and e-bike counts beside the pickup pin', async () => {
  const pill = { count: 8, ebikes: 3, side: PillSide.Right };
  useMapScene.setState({ markers: [{ kind: MarkerKind.Pickup, id: 'p1', at: LOOP, pill }] });
  await render(<MapCanvas />);

  expect(screen.getByLabelText('5 classic · 3 e-bike')).toBeOnTheScreen();
});

test('keeps a nearby station centered when a refresh removes a bike type', async () => {
  const station = { kind: MarkerKind.NearbyStation, id: 's1', at: LOOP, count: 5 } as const;
  const tone = MarkerTone.Normal;
  const frameStyle = { width: layout.stationPillWidth, alignItems: 'center' } as const;
  useMapScene.setState({ markers: [{ ...station, tone, ebikes: 3 }] });
  await render(<MapCanvas />);
  expect(screen.getByTestId('nearby-station')).toHaveProp('collapsable', false);
  expect(screen.getByTestId('nearby-station')).toHaveStyle(frameStyle);

  await act(async () => useMapScene.setState({ markers: [{ ...station, tone, ebikes: 0 }] }));
  expect(screen.queryByLabelText('bolt')).toBeNull();
  expect(screen.getByTestId('nearby-station')).toHaveStyle(frameStyle);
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

test('mounts at the first resolved center and stays mounted when a scene clears the camera', async () => {
  useMapScene.setState(EMPTY_SCENE);
  await render(<MapCanvas />);
  expect(screen.queryByTestId('map-view')).toBeNull();

  await act(async () => useMapScene.setState({ camera: centerOn(NAVY_PIER) }));
  const map = screen.getByTestId('map-view');
  expect(map.props.initialRegion).toMatchObject({
    latitude: NAVY_PIER.lat,
    longitude: NAVY_PIER.lng,
  });

  await act(async () => useMapScene.setState({ camera: null }));
  expect(screen.getByTestId('map-view')).toBe(map);
});

test('applies the latest rider camera when the native map is ready', async () => {
  await render(<MapCanvas />);
  await act(async () => useMapScene.setState({ camera: centerOn(NAVY_PIER) }));
  expect(latestMap().animateToRegion).not.toHaveBeenCalled();
  const view = screen.getByTestId('map-view');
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
  await act(async () => useMapScene.setState({ camera: centerOn(NAVY_PIER) }));
  expect(latestMap().animateToRegion).toHaveBeenCalledWith(
    expect.objectContaining({ latitude: NAVY_PIER.lat, longitude: NAVY_PIER.lng }),
    500,
  );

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

test('opens on the route without sliding from the Loop when a trip is the first scene', async () => {
  const end = { lat: NAVY_PIER.lat, lng: NAVY_PIER.lng - 0.01 };
  useMapScene.setState({
    camera: { kind: CameraKind.Fit, points: [NAVY_PIER, end], padding },
  });
  await render(<MapCanvas />);

  const view = screen.getByTestId('map-view');
  expect(view.props.initialRegion).toMatchObject({
    latitude: expect.closeTo(NAVY_PIER.lat, 4),
    longitude: expect.closeTo(NAVY_PIER.lng - 0.005, 4),
  });
  await fireEvent(view, 'mapReady');
  expect(latestMap().fitToCoordinates).toHaveBeenCalledWith(expect.any(Array), {
    edgePadding: padding,
    animated: false,
  });
});

test('keeps the Apple Maps logo and Legal link above the bottom overlay', async () => {
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 59, right: 0, bottom: 34, left: 0 }}>
      <MapCanvas />
    </SafeAreaInsetsContext.Provider>,
  );
  const mapPadding = () => screen.getByTestId('map-view').props.mapPadding;
  expect(mapPadding()).toEqual({ top: 0, right: 16, bottom: 0, left: 16 });

  await act(async () => useMapScene.setState({ bottomInset: 200 }));
  expect(mapPadding()).toEqual({ top: 0, right: 16, bottom: 174, left: 16 });

  await act(async () => useMapScene.setState({ dimmed: true }));
  expect(mapPadding().bottom).toBe(0);
});

test('pressing a nearby station selects it', async () => {
  useMapScene.setState({
    markers: [
      {
        kind: MarkerKind.NearbyStation,
        id: 's1',
        at: LOOP,
        count: 8,
        ebikes: 3,
        tone: MarkerTone.Normal,
      },
    ],
  });
  await render(<MapCanvas />);

  await fireEvent.press(screen.getByTestId('map-marker'));

  expect(useMapScene.getState().selectedNearbyStationId).toBe('s1');
});

test('pressing the map clears the selected nearby station', async () => {
  useMapScene.setState({
    markers: [
      {
        kind: MarkerKind.NearbyStation,
        id: 's1',
        at: LOOP,
        count: 8,
        ebikes: 3,
        tone: MarkerTone.Normal,
      },
    ],
    selectedNearbyStationId: 's1',
  });
  await render(<MapCanvas />);

  await fireEvent.press(screen.getByTestId('map-view'));

  expect(useMapScene.getState().selectedNearbyStationId).toBeNull();
});

test('pressing a pickup pin does not select a nearby station', async () => {
  useMapScene.setState({
    markers: [{ kind: MarkerKind.Pickup, id: 'p1', at: LOOP }],
  });
  await render(<MapCanvas />);

  await fireEvent.press(screen.getByTestId('map-marker'));

  expect(useMapScene.getState().selectedNearbyStationId).toBeNull();
});

test('fits routes above the overlay without padding twice and leaves a centered camera alone', async () => {
  await render(<MapCanvas />);
  await fireEvent(screen.getByTestId('map-view'), 'mapReady');
  await act(async () => useMapScene.setState({ bottomInset: 200 }));
  expect(latestMap().animateToRegion).toHaveBeenCalledTimes(1);

  await act(async () =>
    useMapScene.setState({ camera: { kind: CameraKind.Fit, points: [LOOP, NAVY_PIER], padding } }),
  );
  expect(latestMap().fitToCoordinates).toHaveBeenLastCalledWith(expect.any(Array), {
    edgePadding: { ...padding, bottom: 152 },
    animated: true,
  });

  await act(async () => useMapScene.setState({ bottomInset: 300 }));
  expect(latestMap().fitToCoordinates).toHaveBeenLastCalledWith(expect.any(Array), {
    edgePadding: { ...padding, bottom: 52 },
    animated: true,
  });
});
