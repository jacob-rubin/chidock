import { StationMode } from '@/services/api/types';
import { stationCardLines } from '@/utils/results/stationCardLines';
import { dropoffStation, pickupStation } from '@/test/fixtures/trip';

const reportedAt = new Date('2026-11-26T14:31:20Z');
const after = (seconds: number) => new Date(reportedAt.getTime() + seconds * 1000);

test('pickup card: bikes, the classic and e-bike split, and the report age', () => {
  const station = pickupStation({ lastReportedAt: reportedAt.toISOString() });

  expect(stationCardLines(station, StationMode.Pickup, after(43))).toEqual({
    count: 8,
    unit: 'bikes',
    detail: '5 classic · 3 e-bike · updated 40 s ago',
  });
});

test('dropoff card: open docks out of capacity and the report age', () => {
  const station = dropoffStation({ lastReportedAt: reportedAt.toISOString() });

  expect(stationCardLines(station, StationMode.Dropoff, after(65))).toEqual({
    count: 6,
    unit: 'open docks',
    detail: 'of 19 docks · updated 1 min ago',
  });
});

test('one of a thing is singular', () => {
  const now = after(5);
  const lastReportedAt = reportedAt.toISOString();

  expect(
    stationCardLines(
      pickupStation({ bikes: 1, ebikes: 0, lastReportedAt }),
      StationMode.Pickup,
      now,
    ),
  ).toEqual({
    count: 1,
    unit: 'bike',
    detail: '1 classic · 0 e-bike · updated just now',
  });
  expect(
    stationCardLines(dropoffStation({ docks: 1, lastReportedAt }), StationMode.Dropoff, now).unit,
  ).toBe('open dock');
});
