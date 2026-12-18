import { useSnapshotStore } from '@/stores/snapshotStore';

const receivedAt = new Date('2026-11-27T12:00:00Z');
const meta = { fetchedAt: '2026-11-27T11:59:30Z', ageSeconds: 30, stale: false };

beforeEach(() => {
  useSnapshotStore.setState(useSnapshotStore.getInitialState());
});

test('has no snapshot before any response', () => {
  expect(useSnapshotStore.getState().latest).toBeNull();
});

test('keeps the newest snapshot and its receipt time when an older one arrives later', () => {
  const { record } = useSnapshotStore.getState();
  record(meta, receivedAt);
  record(
    { ...meta, fetchedAt: '2026-11-27T11:55:00Z', ageSeconds: 305 },
    new Date(receivedAt.getTime() + 5000),
  );
  expect(useSnapshotStore.getState().latest).toEqual({ meta, receivedAtMs: receivedAt.getTime() });
});
