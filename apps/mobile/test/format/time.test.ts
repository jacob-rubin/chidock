import { formatAge, formatClock, formatMinutes, minutes } from '../../src/format';

test.each([
  [0, '1 min'],
  [170, '3 min'],
  [840, '14 min'],
])('formatMinutes(%i) returns %s', (seconds, expected) => {
  expect(formatMinutes(seconds)).toBe(expected);
});

test('minutes returns the rounded duration without its unit', () => {
  expect(minutes(840)).toBe(14);
});

test('formatClock formats the time in the requested locale and time zone', () => {
  const date = new Date('2026-11-26T14:46:00Z');

  expect(formatClock(date, { locale: 'en-US', timeZone: 'America/Chicago' })).toBe('8:46 AM');
});

test.each([
  [4, 'just now'],
  [43, '40 s ago'],
  [840, '14 min ago'],
  [7300, '2 h ago'],
])('formatAge(%i) returns %s', (seconds, expected) => {
  expect(formatAge(seconds)).toBe(expected);
});
