import { BikeKind, bikeCountItems, formatBikeSummary } from '@/utils/format';

describe('bikeCountItems', () => {
  test('returns classic then electric when both are available', () => {
    expect(bikeCountItems(8, 3)).toEqual([
      { kind: BikeKind.Classic, count: 5 },
      { kind: BikeKind.Electric, count: 3 },
    ]);
  });

  test('omits electric when ebikes is 0 or omitted', () => {
    expect(bikeCountItems(5, 0)).toEqual([{ kind: BikeKind.Classic, count: 5 }]);
    expect(bikeCountItems(5)).toEqual([{ kind: BikeKind.Classic, count: 5 }]);
  });

  test('omits classic when only electric bikes are available', () => {
    expect(bikeCountItems(3, 3)).toEqual([{ kind: BikeKind.Electric, count: 3 }]);
  });

  test('returns a single 0 classic item when empty', () => {
    expect(bikeCountItems(0, 0)).toEqual([{ kind: BikeKind.Classic, count: 0 }]);
  });

  test('clamps malformed ebikes above total bikes', () => {
    expect(bikeCountItems(2, 5)).toEqual([{ kind: BikeKind.Electric, count: 2 }]);
  });
});

describe('formatBikeSummary', () => {
  test('formats classic then e-bike when both are available', () => {
    expect(formatBikeSummary(8, 3)).toBe('5 classic · 3 e-bike');
  });

  test('omits e-bike when ebikes is 0 or omitted', () => {
    expect(formatBikeSummary(5, 0)).toBe('5 classic');
    expect(formatBikeSummary(5)).toBe('5 classic');
  });

  test('omits classic when only electric bikes are available', () => {
    expect(formatBikeSummary(3, 3)).toBe('3 e-bike');
  });

  test('returns "0 bikes" when empty', () => {
    expect(formatBikeSummary(0, 0)).toBe('0 bikes');
  });

  test('clamps malformed ebikes above total bikes', () => {
    expect(formatBikeSummary(2, 5)).toBe('2 e-bike');
  });
});
