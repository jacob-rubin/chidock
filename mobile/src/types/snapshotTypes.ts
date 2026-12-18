import type { SnapshotMeta } from '@/services/api/types';

export type SnapshotAge = Pick<SnapshotMeta, 'ageSeconds' | 'stale'>;
