import { savedPlaces } from '@/utils/commutes/savedPlaces';
import type { Commute, SavedPlace } from '@/types/commuteTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };
const NAVY_PIER = { lat: 41.8917, lng: -87.6086 };

function place(label: string, at = LOOP, detail: string | null = null): SavedPlace {
  return { label, detail, ...at };
}

function commute(id: string, origin: SavedPlace, destination: SavedPlace): Commute {
  return { id, name: `${origin.label} → ${destination.label}`, origin, destination, createdAt: '' };
}

describe('savedPlaces', () => {
  test('lists distinct ends in creation order', () => {
    const home = place('Home', LOOP);
    const work = place('Work', NAVY_PIER);

    expect(savedPlaces([commute('a', home, work), commute('b', { ...work }, { ...home })])).toEqual(
      [home, work],
    );
  });

  test('matches labels case-insensitively', () => {
    const home = place('Home', LOOP);
    const work = place('Work', NAVY_PIER);

    expect(
      savedPlaces([commute('a', home, work), commute('b', place('home', LOOP), work)]),
    ).toEqual([home, work]);
  });

  test('keeps places with the same label more than 50 m apart, and different labels at one spot', () => {
    const home = place('Home', LOOP);
    const otherHome = place('Home', NAVY_PIER);
    const gym = place('Gym', LOOP);

    expect(savedPlaces([commute('a', home, otherHome), commute('b', gym, home)])).toEqual([
      home,
      otherHome,
      gym,
    ]);
  });
});
