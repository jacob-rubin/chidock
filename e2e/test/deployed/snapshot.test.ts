import { afterAll, beforeAll, test } from 'vitest';

import { loadDeployedConfig } from '../../src/config.js';
import { FailureCode, ensure } from '../../src/failure.js';
import {
  createSnapshotReader,
  historyDocumentId,
  type SnapshotReader,
} from '../../src/firestore.js';
import { Scenario } from '../../src/scenario.js';
import { validateHistoryMeta, validateLatestDocument } from '../../src/shapes.js';

let snapshots: SnapshotReader | undefined;

beforeAll(() => {
  snapshots = createSnapshotReader(loadDeployedConfig(process.env).projectId);
});

afterAll(async () => {
  await snapshots?.close();
});

// D1: EP-13 runs the refresh job first, so dev Firestore holds a fresh snapshot and its history copy.
test(Scenario.RefreshAndSnapshot, async () => {
  ensure(snapshots, FailureCode.SetupFailed);
  const latestData = await snapshots.readLatest();
  ensure(latestData, FailureCode.SnapshotMissing);
  const latest = validateLatestDocument(latestData, new Date());
  // A newer refresh never removes this copy (24-hour TTL), so this read cannot race the scheduler.
  validateHistoryMeta(await snapshots.readHistoryMeta(historyDocumentId(latest.fetchedAt)), latest);
});
