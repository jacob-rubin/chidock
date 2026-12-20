import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { MarkerKind, RouteState, RouteStyle } from '@/types/mapTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };

beforeEach(() => useMapScene.setState(EMPTY_SCENE));

test('publish replaces the scene and only the current owner can clear it', () => {
  const markers = [{ kind: MarkerKind.NearbyStation, id: 's1', at: LOOP, count: 3 }];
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
