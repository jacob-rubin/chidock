import { formatCount } from '../../src/format';

test('formatCount uses the singular noun only for one', () => {
  expect(formatCount(1, 'bike', 'bikes')).toBe('1 bike');
  expect(formatCount(6, 'open dock', 'open docks')).toBe('6 open docks');
});
