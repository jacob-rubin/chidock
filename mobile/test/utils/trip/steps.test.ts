import type { TripLeg } from '@/services/api/types';
import { StepRowIcon, StepRowState, TripPhase } from '@/types/trip/tripTypes';
import { currentRowIndex, displaySteps, maneuverFor, stepWindow } from '@/utils/trip/steps';

const names = {
  pickup: 'Clinton St & Monroe St',
  dropoff: 'Wells St & Hubbard St',
  destination: 'Work',
};

function leg(steps: TripLeg['steps'], points = 6): TripLeg {
  return {
    kind: 'walk',
    from: { lat: 41.88, lng: -87.64 },
    to: { lat: 41.89, lng: -87.63 },
    distanceMeters: 210,
    durationSeconds: 180,
    polyline: Array.from(
      { length: points },
      (_, i) => [41.88 + i * 0.001, -87.64] as [number, number],
    ),
    steps,
  };
}

test.each([
  ['Turn right onto Monroe St', StepRowIcon.TurnRight],
  ['Slight right', StepRowIcon.TurnRight],
  ['sharp RIGHT onto Wells St', StepRowIcon.TurnRight],
  ['Bear right at the fork', StepRowIcon.TurnRight],
  ['Keep right', StepRowIcon.TurnRight],
  ['Turn left onto Wells St', StepRowIcon.TurnLeft],
  ['Keep left', StepRowIcon.TurnLeft],
  ['Head north on Clinton St', StepRowIcon.Straight],
  ['Continue onto the Riverwalk; the river is on your right', StepRowIcon.Straight],
])('"%s" shows %s', (instruction, icon) => {
  expect(maneuverFor(instruction)).toBe(icon);
});

test('the walk to the pickup hides empty steps and names the station on arrival', () => {
  const rows = displaySteps(
    leg([
      { instruction: '', distanceMeters: 0, pathIndex: 0 },
      { instruction: 'Head north on Clinton St', distanceMeters: 150, pathIndex: 0 },
      { instruction: 'Turn right onto Monroe St', distanceMeters: 60, pathIndex: 2 },
      { instruction: 'The destination is on your left', distanceMeters: 0, pathIndex: 5 },
    ]),
    TripPhase.WalkToPickup,
    names,
    6,
  );

  expect(rows).toEqual([
    {
      text: 'Head north on Clinton St',
      icon: StepRowIcon.Straight,
      pathIndex: 0,
      distanceMeters: 150,
      detail: null,
    },
    {
      text: 'Turn right onto Monroe St',
      icon: StepRowIcon.TurnRight,
      pathIndex: 2,
      distanceMeters: 60,
      detail: null,
    },
    {
      text: 'Station is on your left',
      icon: StepRowIcon.Pin,
      pathIndex: 5,
      distanceMeters: null,
      detail: null,
    },
  ]);
});

test('the ride names the dock and appends one when Apple gives no arrival step', () => {
  const ride = displaySteps(
    leg([{ instruction: 'Your destination is on your right.', distanceMeters: 0, pathIndex: 5 }]),
    TripPhase.Ride,
    names,
    6,
  );
  const plain = displaySteps(
    leg([{ instruction: 'Head east on Monroe St', distanceMeters: 600, pathIndex: 0 }]),
    TripPhase.Ride,
    names,
    6,
  );

  expect(ride.map(({ text, icon }) => [text, icon])).toEqual([
    ['Dock is on your right', StepRowIcon.Dock],
  ]);
  expect(plain.at(-1)).toEqual({
    text: 'Dock at Wells St & Hubbard St',
    icon: StepRowIcon.Dock,
    pathIndex: 5,
    distanceMeters: null,
    detail: null,
  });
});

test('the last walk starts with the dock row and names the destination', () => {
  const rows = displaySteps(
    leg([
      { instruction: 'Head east on Hubbard St', distanceMeters: 140, pathIndex: 0 },
      {
        instruction: 'Turn left, the destination is on your right',
        distanceMeters: 40,
        pathIndex: 3,
      },
    ]),
    TripPhase.WalkToDestination,
    names,
    6,
  );

  expect(rows.map(({ text, icon, detail }) => [text, icon, detail])).toEqual([
    ['Dock at Wells St & Hubbard St', StepRowIcon.Dock, '6 open'],
    ['Head east on Hubbard St', StepRowIcon.Straight, null],
    ['Turn left · Work is on your right', StepRowIcon.TurnLeft, null],
  ]);
  expect(rows[0]?.pathIndex).toBe(-1);
});

test('the current row is the last one starting at or before the rider', () => {
  const rows = displaySteps(
    leg([
      { instruction: 'Head north on Clinton St', distanceMeters: 150, pathIndex: 0 },
      { instruction: 'Turn right onto Monroe St', distanceMeters: 60, pathIndex: 2 },
    ]),
    TripPhase.WalkToPickup,
    names,
    6,
  );

  expect(currentRowIndex(rows, 0)).toBe(0);
  expect(currentRowIndex(rows, 1)).toBe(0);
  expect(currentRowIndex(rows, 2)).toBe(1);
  expect(currentRowIndex(rows, 4)).toBe(1);
});

test('the window shows the previous, current, and next rows', () => {
  const rows = ['a', 'b', 'c', 'd'].map((text, pathIndex) => ({
    text,
    icon: StepRowIcon.Straight,
    pathIndex,
    distanceMeters: null,
    detail: null,
  }));

  expect(stepWindow(rows, 0).map(({ text, state }) => [text, state])).toEqual([
    ['a', StepRowState.Current],
    ['b', StepRowState.Next],
    ['c', StepRowState.Next],
  ]);
  expect(stepWindow(rows, 2).map(({ text, state }) => [text, state])).toEqual([
    ['b', StepRowState.Done],
    ['c', StepRowState.Current],
    ['d', StepRowState.Next],
  ]);
  expect(stepWindow(rows, 3).map(({ text, state }) => [text, state])).toEqual([
    ['c', StepRowState.Done],
    ['d', StepRowState.Current],
  ]);
});
