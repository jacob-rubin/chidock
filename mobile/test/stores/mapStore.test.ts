import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { MarkerKind, MarkerTone, RouteState, RouteStyle, type SceneMarker } from '@/types/mapTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };

beforeEach(() => useMapScene.setState(EMPTY_SCENE));

test('publish replaces the scene and only the current owner can clear it', () => {
  const markers: SceneMarker[] = [
    {
      kind: MarkerKind.NearbyStation,
      id: 's1',
      at: LOOP,
      count: 3,
      ebikes: 1,
      tone: MarkerTone.Normal,
    },
  ];
  const routes = [
    { id: 'r1', style: RouteStyle.Walk, state: RouteState.Active, points: [LOOP, LOOP] },
  ];
  const owner = Symbol('scene');
  useMapScene.getState().publish(owner, { ...EMPTY_SCENE, markers, routes, dimmed: true });
  expect(useMapScene.getState()).toMatchObject({ markers, routes, camera: null, dimmed: true });

  useMapScene.getState().resetScene(Symbol('later'));
  expect(useMapScene.getState().markers).toEqual(markers);

  useMapScene.getState().resetScene(owner);
  expect(useMapScene.getState()).toMatchObject(EMPTY_SCENE);
});

test('setBottomInset records how much of the map bottom an overlay covers', () => {
  useMapScene.getState().setBottomInset(180);
  expect(useMapScene.getState().bottomInset).toBe(180);
});

test('resetting the scene clears the selected nearby station', () => {
  const owner = Symbol('scene');
  useMapScene.getState().publish(owner, EMPTY_SCENE);
  useMapScene.getState().selectNearbyStation('s1');
  useMapScene.getState().resetScene(owner);
  expect(useMapScene.getState().selectedNearbyStationId).toBeNull();
});
