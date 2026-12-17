import { midpoint, regionFor } from '@/components/map/camera';
import {
  CameraKind,
  EMPTY_SCENE,
  MarkerKind,
  RouteState,
  RouteStyle,
  useMapScene,
} from '@/components/map/scene';

const LOOP = { lat: 41.8781, lng: -87.6298 };

beforeEach(() => useMapScene.setState(EMPTY_SCENE));

test('setScene replaces only the given parts and resetScene clears everything', () => {
  const markers = [{ kind: MarkerKind.NearbyStation, id: 's1', at: LOOP, count: 3 }];
  const routes = [
    { id: 'r1', style: RouteStyle.Walk, state: RouteState.Active, points: [LOOP, LOOP] },
  ];
  useMapScene.getState().setScene({ markers, routes });
  useMapScene.getState().setScene({ dimmed: true });

  expect(useMapScene.getState()).toMatchObject({ markers, routes, camera: null, dimmed: true });

  useMapScene.getState().resetScene();
  expect(useMapScene.getState()).toMatchObject(EMPTY_SCENE);
});

test('a centered camera spans the given meters in both directions', () => {
  const region = regionFor(LOOP, 1200);

  expect(region.latitude).toBe(LOOP.lat);
  expect(region.longitude).toBe(LOOP.lng);
  expect(region.latitudeDelta).toBeCloseTo(1200 / 111_320, 6);
  // A degree of longitude is shorter at Chicago's latitude.
  expect(region.longitudeDelta).toBeCloseTo(
    1200 / (111_320 * Math.cos((LOOP.lat * Math.PI) / 180)),
    6,
  );
  expect(CameraKind.Center).toBe('center');
});

test('midpoint is the point halfway along the line', () => {
  const a = { lat: 41.0, lng: -87.0 };
  const b = { lat: 41.0, lng: -87.01 };
  const c = { lat: 41.0, lng: -87.03 };

  expect(midpoint([a, b, c])?.lng).toBeCloseTo(-87.015, 6);
  expect(midpoint([a])).toEqual(a);
  expect(midpoint([])).toBeNull();
});
