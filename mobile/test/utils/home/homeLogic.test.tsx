import { markerTone, summaryFor } from '@/utils/home/homeLogic';
import { MarkerTone } from '@/types/mapTypes';

const LOOP = { lat: 41.8781, lng: -87.6298 };
// About 111 m north of the Loop per 0.001 degrees.
const near = (bikes: number, step = 1) => ({ lat: LOOP.lat + 0.0005 * step, lng: LOOP.lng, bikes });
const far = (bikes: number) => ({ lat: LOOP.lat + 0.01, lng: LOOP.lng, bikes });
const fresh = { ageSeconds: 43, stale: false };

describe('markerTone', () => {
  test.each([
    [5, 2, false, MarkerTone.Normal],
    [2, 2, false, MarkerTone.Normal],
    [1, 2, false, MarkerTone.Muted],
    [9, 2, true, MarkerTone.Muted],
    [0, 2, false, MarkerTone.Empty],
    [0, 2, true, MarkerTone.Empty],
  ])('%i bikes with minimum %i (stale %s) is %s', (bikes, minBikes, stale, tone) => {
    expect(markerTone({ bikes }, minBikes, stale)).toBe(tone);
  });
});

describe('summaryFor', () => {
  const nearbySubtitle = 'Within a 5-min walk · updated 40 s ago';

  test('counts stations within 400 m that meet the minimum', () => {
    const stations = [2, 5, 3, 8, 11, 14].map((bikes, i) => near(bikes, i));

    expect(
      summaryFor({
        stations: [...stations, far(20)],
        position: LOOP,
        minBikes: 2,
        snapshot: fresh,
      }),
    ).toEqual({ title: '6 stations with bikes nearby', subtitle: nearbySubtitle, showClock: true });
  });

  test('uses the singular for one station', () => {
    expect(
      summaryFor({
        stations: [near(1), near(5, 2)],
        position: LOOP,
        minBikes: 2,
        snapshot: fresh,
      }),
    ).toEqual({ title: '1 station with bikes nearby', subtitle: nearbySubtitle, showClock: true });
  });

  test('says none when nothing nearby meets the minimum', () => {
    expect(
      summaryFor({ stations: [near(1)], position: LOOP, minBikes: 2, snapshot: fresh }),
    ).toEqual({
      title: 'No stations with bikes nearby',
      subtitle: nearbySubtitle,
      showClock: true,
    });
  });

  test('explains gray counts when the data is stale', () => {
    expect(
      summaryFor({
        stations: [near(5)],
        position: LOOP,
        minBikes: 2,
        snapshot: { ageSeconds: 840, stale: true },
      }),
    ).toEqual({
      title: 'Counts shown in gray',
      subtitle: 'Check the dock before you rely on them',
      showClock: false,
    });
  });

  test('is hidden without a position', () => {
    expect(
      summaryFor({ stations: [near(5)], position: null, minBikes: 2, snapshot: fresh }),
    ).toBeNull();
  });

  test.each([LOOP, null])('says stations are loading before any data (position %j)', (position) => {
    expect(summaryFor({ stations: [], position, minBikes: 2, snapshot: null })).toEqual({
      title: 'Loading nearby stations…',
      subtitle: 'Checking live bike counts',
      showClock: false,
    });
  });
});
