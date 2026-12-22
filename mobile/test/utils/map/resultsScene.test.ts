import { dropoffStation, fromMyLocation, okTrip, pickupStation } from '@/test/fixtures/trip';
import { MarkerKind, PillSide } from '@/types/mapTypes';
import { ResultViewKind } from '@/utils/results/resultView';
import { markersFor } from '@/utils/map/resultsScene';

const PICKUP = { lat: 41.88, lng: -87.64 };
const { Left, Right } = PillSide;

test.each([
  ['east, side by side', { lat: 41.88, lng: -87.62 }, Left, Right],
  ['mostly east', { lat: 41.885, lng: -87.62 }, Left, Right],
  ['mostly north', { lat: 41.9, lng: -87.63 }, Right, Left],
  ['west', { lat: 41.88, lng: -87.66 }, Right, Left],
])(
  'keeps the station pills off each other when the dropoff is %s',
  (_, dropoffAt, pickupSide, dropoffSide) => {
    const trip = okTrip({ pickup: pickupStation(PICKUP), dropoff: dropoffStation(dropoffAt) });
    const markers = markersFor(fromMyLocation(), trip, ResultViewKind.Ready, undefined);

    expect(markers).toContainEqual(
      expect.objectContaining({
        kind: MarkerKind.Pickup,
        pill: { count: 8, ebikes: 3, side: pickupSide },
      }),
    );
    expect(markers).toContainEqual(
      expect.objectContaining({
        kind: MarkerKind.Dropoff,
        pill: { count: 6, side: dropoffSide },
      }),
    );
  },
);
