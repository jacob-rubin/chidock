import { DEFAULT_SPAN_METERS, LOOP } from '@/constants';
import { CameraKind } from '@/types/mapTypes';
import { searchCamera } from '@/utils/map/searchScene';

const pier = { lat: 41.8917, lng: -87.6086 };
const field = { lat: 41.9484, lng: -87.6553 };
const nothing = { places: [], origin: null, destination: null, position: null };

test('fits every listed place and ignores the chosen ones', () => {
  const camera = searchCamera({ ...nothing, places: [pier, field], origin: LOOP }, 100);
  expect(camera).toMatchObject({
    kind: CameraKind.Fit,
    points: [pier, field],
    padding: { top: 100 },
  });
});

test('fits the chosen start and destination when nothing is listed', () => {
  const camera = searchCamera({ ...nothing, origin: LOOP, destination: pier }, 100);
  expect(camera).toMatchObject({ kind: CameraKind.Fit, points: [LOOP, pier] });
});

test.each([
  ['a single place', { ...nothing, places: [pier] }, pier],
  ['the rider', { ...nothing, position: field }, field],
  ['the Loop without a position', nothing, LOOP],
])('centers on %s at the usual zoom', (_name, input, at) => {
  expect(searchCamera(input, 100)).toEqual({
    kind: CameraKind.Center,
    at,
    spanMeters: DEFAULT_SPAN_METERS,
  });
});
