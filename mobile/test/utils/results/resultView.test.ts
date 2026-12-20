import { haversineMeters } from '@chidock/shared/mobile';
import { SelectionWarning, TripOutcome } from '@/services/api/types';
import { CompassDirection } from '@/utils/geo/compassDirection';
import { ResultViewKind, resultViewFor, warningCopy } from '@/utils/results/resultView';
import {
  fromMyLocation,
  homeToWorkCommute,
  LOOP,
  okTrip,
  outsideTrip,
  walkInsteadTrip,
} from '@/test/fixtures/trip';

const METERS_PER_DEGREE_LAT = 111_320;
const south = (meters: number) => ({
  lat: LOOP.lat - meters / METERS_PER_DEGREE_LAT,
  lng: LOOP.lng,
});

describe('resultViewFor', () => {
  test.each([
    ['ok without warnings', okTrip(), ResultViewKind.Ready],
    [
      'ok with a warning',
      okTrip({ warnings: [SelectionWarning.LowAvailabilityPickup] }),
      ResultViewKind.Warning,
    ],
    [
      'ok with both warnings',
      okTrip({ warnings: [SelectionWarning.FarPickup, SelectionWarning.LowAvailabilityDropoff] }),
      ResultViewKind.Warning,
    ],
    ['walk_instead', walkInsteadTrip(), ResultViewKind.WalkInstead],
    [
      'destination outside',
      outsideTrip(TripOutcome.DestinationOutsideServiceArea),
      ResultViewKind.DestinationOutside,
    ],
    [
      'origin outside',
      outsideTrip(TripOutcome.OriginOutsideServiceArea),
      ResultViewKind.OriginOutside,
    ],
  ])('%s', (_name, trip, kind) => {
    expect(resultViewFor(trip, fromMyLocation(), LOOP)).toEqual({ kind, commuteAway: null });
  });

  test('a commute opened within 400 m of its start is not away', () => {
    expect(resultViewFor(okTrip(), homeToWorkCommute(), south(300)).commuteAway).toBeNull();
  });

  test('a commute opened 3.1 km south of its start says how far and which way', () => {
    const position = south(3100);
    const { commuteAway } = resultViewFor(okTrip(), homeToWorkCommute(), position);

    expect(commuteAway).toEqual({
      distanceMeters: haversineMeters(LOOP, position),
      direction: CompassDirection.South,
    });
    expect(commuteAway?.distanceMeters).toBeCloseTo(3100, -1);
  });

  test('without a position, or for a trip that is not a commute, nothing is away', () => {
    expect(resultViewFor(okTrip(), homeToWorkCommute(), null).commuteAway).toBeNull();
    expect(resultViewFor(okTrip(), fromMyLocation(LOOP), south(3100)).commuteAway).toBeNull();
  });
});

describe('warningCopy', () => {
  const context = { minBikes: 2, minDocks: 3, destinationLabel: 'Work' };

  test.each([
    [
      SelectionWarning.LowAvailabilityPickup,
      'Few bikes nearby.',
      'No station within a 5-min walk has 2 or more. This one has the most.',
    ],
    [
      SelectionWarning.FarPickup,
      'No bikes close by.',
      'No station within a 5-min walk has 2 or more. This is the closest that does.',
    ],
    [
      SelectionWarning.LowAvailabilityDropoff,
      'Few open docks near Work.',
      'No station within a 5-min walk has 3 or more open. This one has the most.',
    ],
    [
      SelectionWarning.FarDropoff,
      'No open docks close by.',
      'No station within a 5-min walk of Work has 3 or more open. This is the closest that does.',
    ],
  ])('%s', (warning, lead, rest) => {
    expect(warningCopy(warning, context)).toEqual({ lead, rest });
  });
});
