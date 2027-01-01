import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';

const LOOP = { lat: 41.8781, lng: -87.6298 };

const request = {
  origin: currentLocationOrigin(LOOP),
  destination: { label: 'Navy Pier', detail: '600 E Grand Ave', lat: 41.8917, lng: -87.6086 },
} as JourneyRequest;

beforeEach(() => useJourney.getState().clear());

test('starts empty', () => {
  expect(useJourney.getState().request).toBeNull();
});

test('OriginKind only allows current location and typed places', () => {
  expect(Object.values(OriginKind)).toEqual(['current_location', 'place']);
});

test('setRequest stores the request and clear removes it', () => {
  useJourney.getState().setRequest(request);
  expect(useJourney.getState().request).toEqual(request);

  useJourney.getState().clear();
  expect(useJourney.getState().request).toBeNull();
  expect(useJourney.getState().selectedTrip).toBeNull();
});

test('replacing the request clears the selected itinerary', () => {
  useJourney.getState().setRequest(request);
  useJourney.getState().selectTrip({
    trip: { outcome: 'ok' } as never,
    minBikes: 2,
    minDocks: 2,
    plannedAt: new Date('2026-11-26T14:32:00Z'),
  });
  useJourney.getState().setRequest({
    ...request,
    destination: { ...request.destination, label: 'Work' },
  });
  expect(useJourney.getState().selectedTrip).toBeNull();
});

test('does not expose associateCommute', () => {
  expect('associateCommute' in useJourney.getState()).toBe(false);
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
