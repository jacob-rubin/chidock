// Test helpers for consumers of @chidock/shared (`@chidock/shared/testing`). Must not import Vitest.
export { sampleStationInformationFeed, sampleStationStatusFeed } from './feeds.js';
export { LOOP, makeSnapshot, makeStation, offsetMeters } from './stations.js';
export { FIXTURE_NOW, FIXTURE_NOW_SECONDS } from './time.js';
