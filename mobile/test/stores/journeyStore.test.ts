import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';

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
  useJourney.getState().setRequest({ ...request, commuteId: 'next' });
  expect(useJourney.getState().selectedTrip).toBeNull();
});

test('saving a commute keeps the selected itinerary', () => {
  const selected = {
    trip: { outcome: 'ok' } as never,
    minBikes: 2,
    minDocks: 2,
    plannedAt: new Date('2026-11-26T14:32:00Z'),
  };
  useJourney.getState().setRequest(request);
  useJourney.getState().selectTrip(selected);
  useJourney.getState().associateCommute('c9');
  expect(useJourney.getState().request?.commuteId).toBe('c9');
  expect(useJourney.getState().selectedTrip).toEqual(selected);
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
