import { snapshotAge } from '@/utils/stations/snapshotAge';

const receivedAt = Date.parse('2026-11-27T12:00:00Z');

test('adds only whole seconds since receipt and tolerates a clock moving backwards', () => {
  const meta = { ageSeconds: 40, stale: false };
  expect(snapshotAge(meta, receivedAt, receivedAt)).toEqual(meta);
  expect(snapshotAge(meta, receivedAt, receivedAt - 5000)).toEqual(meta);
  expect(snapshotAge(meta, receivedAt, receivedAt + 25_900)).toEqual({
    ageSeconds: 65,
    stale: false,
  });
});

test('becomes stale once the age passes 600 seconds', () => {
  const meta = { ageSeconds: 590, stale: false };
  expect(snapshotAge(meta, receivedAt, receivedAt + 10_000)).toEqual({
    ageSeconds: 600,
    stale: false,
  });
  expect(snapshotAge(meta, receivedAt, receivedAt + 11_000)).toEqual({
    ageSeconds: 601,
    stale: true,
  });
});

test('stays stale when the server said so', () => {
  const meta = { ageSeconds: 10, stale: true };
  expect(snapshotAge(meta, receivedAt, receivedAt)).toEqual(meta);
});
