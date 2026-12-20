import type { TripLeg } from '@/services/api/types';
import {
  cumulativeMeters,
  distanceToNextRow,
  legProgress,
  projectOnPolyline,
  remainingSeconds,
} from '@/utils/trip/progress';

// About 111 m per 0.001° of latitude; Clinton St runs north from Monroe St.
const STEP = 0.001;
const start = { lat: 41.8807, lng: -87.6411 };
const north = (n: number, east = 0): [number, number] => [
  start.lat + n * STEP,
  start.lng + east * STEP,
];
const line: [number, number][] = [north(0), north(1), north(2), north(2, 1)];

function leg(polyline: [number, number][], durationSeconds = 300): TripLeg {
  return {
    kind: 'walk',
    from: { lat: polyline[0]![0], lng: polyline[0]![1] },
    to: { lat: polyline.at(-1)![0], lng: polyline.at(-1)![1] },
    distanceMeters: 0,
    durationSeconds,
    polyline,
    steps: [],
  };
}

test('cumulative distance starts at 0 and adds each segment', () => {
  const cumulative = cumulativeMeters(line);

  expect(cumulative).toHaveLength(4);
  expect(cumulative[0]).toBe(0);
  expect(cumulative[1]).toBeCloseTo(111.2, 0);
  expect(cumulative[2]).toBeCloseTo(222.4, 0);
  expect(cumulative[3]! - cumulative[2]!).toBeCloseTo(82.9, 0);
});

test('a position beside the line projects onto the nearest segment', () => {
  const beside = { lat: start.lat + 1.5 * STEP, lng: start.lng + 0.0002 };

  const projection = projectOnPolyline(beside, line);

  expect(projection.segmentIndex).toBe(1);
  expect(projection.alongMeters).toBeCloseTo(166.8, 0);
  expect(projection.offRouteMeters).toBeCloseTo(16.6, 0);
});

test('positions before the start and past the end clamp to the ends', () => {
  const before = projectOnPolyline({ lat: start.lat - STEP, lng: start.lng }, line);
  const after = projectOnPolyline({ lat: start.lat + 2 * STEP, lng: start.lng + 3 * STEP }, line);

  expect(before).toMatchObject({ segmentIndex: 0, alongMeters: 0 });
  expect(after.segmentIndex).toBe(2);
  expect(after.alongMeters).toBeCloseTo(cumulativeMeters(line)[3]!, 0);
});

test('a single-point polyline projects onto that point', () => {
  const projection = projectOnPolyline({ lat: start.lat + STEP, lng: start.lng }, [north(0)]);

  expect(projection).toMatchObject({ segmentIndex: 0, alongMeters: 0 });
  expect(projection.offRouteMeters).toBeCloseTo(111.2, 0);
});

test('distance to the next row runs to its start, or to the end of the leg', () => {
  const cumulative = cumulativeMeters(line);

  expect(distanceToNextRow(cumulative, 2, 50)).toBeCloseTo(172.4, 0);
  expect(distanceToNextRow(cumulative, null, 250)).toBeCloseTo(cumulative[3]! - 250, 5);
  expect(distanceToNextRow(cumulative, 1, 200)).toBe(0);
});

test('remaining time scales the leg duration by the distance left', () => {
  expect(remainingSeconds(leg(line, 300), 0, 300)).toBe(300);
  expect(remainingSeconds(leg(line, 300), 100, 400)).toBe(225);
  expect(remainingSeconds(leg(line, 300), 500, 400)).toBe(0);
  expect(remainingSeconds(leg([north(0)], 60), 0, 0)).toBe(0);
});

test('leg progress without a position starts at the beginning', () => {
  const progress = legProgress(leg(line, 300), null);

  expect(progress).toMatchObject({ segmentIndex: 0, alongMeters: 0, fraction: 0 });
  expect(progress.remainingSeconds).toBe(300);
  expect(progress.lengthMeters).toBeCloseTo(305.3, 0);
});

test('leg progress halfway along reports the fraction and time left', () => {
  const progress = legProgress(leg(line, 300), { lat: start.lat + STEP, lng: start.lng });

  expect(progress.segmentIndex).toBe(1);
  expect(progress.fraction).toBeCloseTo(0.364, 2);
  expect(progress.remainingSeconds).toBeCloseTo(190.7, 0);
  expect(progress.remainingMeters).toBeCloseTo(194.1, 0);
});
