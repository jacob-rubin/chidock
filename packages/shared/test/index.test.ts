import { describe, expect, it } from 'vitest';

import * as shared from '../src/index.js';
// Type-only exports EP-02, EP-03, and EP-04 rely on; `pnpm typecheck` fails if any is missing.
import type {
  CompactStation,
  LatLng,
  MergeResult,
  Selection,
  SelectionWarning,
  Snapshot,
  StationMode,
} from '../src/index.js';

export type ExportedTypes = [
  CompactStation,
  LatLng,
  MergeResult,
  Selection,
  SelectionWarning,
  Snapshot,
  StationMode,
];

const RUNTIME_EXPORTS = [
  // Feeds
  'parseStationInformation',
  'parseStationStatus',
  'GbfsParseError',
  'SUPPORTED_GBFS_VERSION',
  // Merge
  'mergeFeeds',
  // Snapshot
  'SnapshotJsonSchema',
  'serializeSnapshot',
  'parseSnapshot',
  'snapshotAgeSeconds',
  'isSnapshotStale',
  'snapshotDocumentId',
  'defaultSnapshotFilePath',
  // Geo
  'haversineMeters',
  // Selection
  'availableCount',
  'isUsable',
  'selectStation',
  'nearbyStations',
  'checkServiceArea',
  // Constants
  'FRESHNESS_SECONDS',
  'NEAR_RADIUS_METERS',
  'SERVICE_AREA_RADIUS_METERS',
  'STALE_SNAPSHOT_SECONDS',
  'DEFAULT_THRESHOLD',
  'MIN_THRESHOLD',
  'MAX_THRESHOLD',
];

describe('@chidock/shared entry point', () => {
  it.each(RUNTIME_EXPORTS)('exports %s', (name) => {
    expect((shared as Record<string, unknown>)[name]).toBeDefined();
  });

  it('keeps the deprecated EP-00 placeholder until the service placeholder tests are removed', () => {
    expect(shared.SHARED_PACKAGE_NAME).toBe('@chidock/shared');
  });
});
