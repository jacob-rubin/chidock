import { LegKind } from '@/lib/api/types';
import { legRows } from '@/features/route/legs';
import { fromMyLocation, okTrip } from '@/test/features/results/fixtures';

const clock = { locale: 'en-US', timeZone: 'America/Chicago' };
const plannedAt = new Date('2026-11-26T14:32:00Z');

test('three rows with titles, details, and start times, and the arrival time', () => {
  const trip = okTrip();
  const { rows, arrival } = legRows(trip, fromMyLocation(), plannedAt, clock);

  expect(
    rows.map(({ kind, title, subtitle, startsAt }) => ({ kind, title, subtitle, startsAt })),
  ).toEqual([
    {
      kind: LegKind.Walk,
      title: 'Walk to Clinton St & Monroe St',
      subtitle: '3 min · 210 m · 8 bikes',
      startsAt: '8:32',
    },
    {
      kind: LegKind.Ride,
      title: 'Ride to Wells St & Hubbard St',
      subtitle: '9 min · 2.4 km · 6 open docks',
      startsAt: '8:35',
    },
    { kind: LegKind.Walk, title: 'Walk to Work', subtitle: '2 min · 180 m', startsAt: '8:44' },
  ]);
  expect(rows.map((row) => row.leg)).toEqual(trip.legs);
  expect(arrival).toBe('8:46 AM');
});
