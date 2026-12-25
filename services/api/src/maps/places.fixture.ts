import type { Place } from './types.js';

const fakeId = (name: string) => `fake-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`;

const place = (name: string, lat: number, lng: number): Place => ({
  id: fakeId(name),
  name,
  address: null,
  lat,
  lng,
});

/** Chicago landmarks the fake provider searches. */
export const FIXTURE_PLACES: readonly Place[] = [
  place('Willis Tower', 41.8789, -87.6359),
  place('Chicago Union Station', 41.8786, -87.6403),
  place('Ogilvie Transportation Center', 41.8832, -87.6406),
  place('Navy Pier', 41.8917, -87.6086),
  place('Millennium Park', 41.8826, -87.6226),
  place('Field Museum', 41.8663, -87.617),
  place('Wrigley Field', 41.9484, -87.6553),
  place('Lincoln Park Zoo', 41.9211, -87.634),
  place('UIC Quad', 41.8708, -87.6505),
  place('Logan Square', 41.9294, -87.7076),
  place('Wicker Park', 41.9088, -87.6776),
  place('University of Chicago', 41.7886, -87.5987),
  place('Garfield Park Conservatory', 41.8863, -87.7173),
  place('Chinatown Gate', 41.8526, -87.6322),
  place("O'Hare International Airport", 41.9742, -87.9073),
];
