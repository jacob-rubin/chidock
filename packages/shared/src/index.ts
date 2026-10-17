// Public API of @chidock/shared: Divvy GBFS parsing, feed merge, snapshot format, distance, and
// station selection. Test helpers live in @chidock/shared/testing.

export {
  GbfsEnvelopeSchema,
  GbfsParseError,
  SUPPORTED_GBFS_VERSION,
  StationInformationSchema,
  StationStatusSchema,
  parseStationInformation,
  parseStationStatus,
  type GbfsFeed,
  type StationInformation,
  type StationStatus,
} from './gbfs.js';
export { EARTH_RADIUS_METERS, haversineMeters, type LatLng } from './geo.js';
export { mergeFeeds, type MergeResult, type MergeStats } from './merge.js';
export {
  DEFAULT_THRESHOLD,
  FRESHNESS_SECONDS,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  NEAR_RADIUS_METERS,
  SERVICE_AREA_RADIUS_METERS,
  availableCount,
  checkServiceArea,
  isUsable,
  nearbyStations,
  selectStation,
  type NearbyStation,
  type Selection,
  type SelectionWarning,
  type StationMode,
} from './selection.js';
export {
  STALE_SNAPSHOT_SECONDS,
  SnapshotJsonSchema,
  defaultSnapshotFilePath,
  isSnapshotStale,
  parseSnapshot,
  serializeSnapshot,
  snapshotAgeSeconds,
  snapshotDocumentId,
  type CompactStation,
  type Snapshot,
  type SnapshotJson,
} from './snapshot.js';

/** @deprecated placeholder from EP-00; EP-02 and EP-03 delete the service tests that import it. */
export const SHARED_PACKAGE_NAME = '@chidock/shared';
