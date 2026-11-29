import {
  currentLocationOrigin,
  OriginKind,
  useJourney,
  type JourneyRequest,
} from '../../src/journey/journey';

const LOOP = { lat: 41.8781, lng: -87.6298 };

const request: JourneyRequest = {
  origin: currentLocationOrigin(LOOP),
  destination: { label: 'Navy Pier', detail: '600 E Grand Ave', lat: 41.8917, lng: -87.6086 },
  commuteId: null,
};

beforeEach(() => useJourney.getState().clear());

test('starts empty', () => {
  expect(useJourney.getState().request).toBeNull();
});

test('setRequest stores the request and clear removes it', () => {
  useJourney.getState().setRequest(request);
  expect(useJourney.getState().request).toEqual(request);

  useJourney.getState().clear();
  expect(useJourney.getState().request).toBeNull();
});

test('the current-location origin is "My location" with no detail', () => {
  expect(currentLocationOrigin(LOOP)).toEqual({
    kind: OriginKind.CurrentLocation,
    label: 'My location',
    detail: null,
    ...LOOP,
  });
});

test('is not persisted', () => {
  expect('persist' in useJourney).toBe(false);
});
