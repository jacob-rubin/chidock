import type { LatLng } from '@chidock/shared';
import { LOOP } from '@chidock/shared/testing';
import { describe, expect, it, vi } from 'vitest';

import { MapsProviderKind } from '../../src/config.js';
import { withSearchCache } from '../../src/maps/searchCache.js';
import {
  MapsUpstreamError,
  TransportType,
  type Directions,
  type MapsProvider,
  type Place,
} from '../../src/maps/types.js';

const NAVY_PIER: Place = {
  id: 'I-PIER',
  name: 'Navy Pier',
  address: null,
  lat: 41.8917,
  lng: -87.6086,
};
const DIRECTIONS: Directions = { distanceMeters: 1, durationSeconds: 1, polyline: [], steps: [] };

function spyProvider() {
  const search = vi.fn((_q: string, _near: LatLng) => Promise.resolve([NAVY_PIER]));
  const directions = vi.fn(() => Promise.resolve(DIRECTIONS));
  const lookup = vi.fn(() => Promise.resolve([NAVY_PIER]));
  const provider: MapsProvider = { name: MapsProviderKind.Fake, search, lookup, directions };
  return { provider, search, lookup, directions };
}

const options = { max: 5000, ttlMs: 24 * 3600 * 1000 };

describe('withSearchCache', () => {
  it('serves a repeat query from the cache, ignoring case and extra whitespace', async () => {
    const { provider, search } = spyProvider();
    const cached = withSearchCache(provider, options);
    expect(await cached.search('navy pier', LOOP)).toEqual([NAVY_PIER]);
    expect(await cached.search('  Navy   PIER ', LOOP)).toEqual([NAVY_PIER]);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('shares an entry for points that round to the same 3 decimals', async () => {
    const { provider, search } = spyProvider();
    const cached = withSearchCache(provider, options);
    await cached.search('navy', { lat: 41.87812, lng: -87.62981 });
    await cached.search('navy', { lat: 41.87809, lng: -87.62979 });
    await cached.search('navy', { lat: 41.8791, lng: -87.6298 });
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const { provider, search } = spyProvider();
    search.mockRejectedValueOnce(new MapsUpstreamError('search failed'));
    const cached = withSearchCache(provider, options);
    await expect(cached.search('navy', LOOP)).rejects.toBeInstanceOf(MapsUpstreamError);
    expect(await cached.search('navy', LOOP)).toEqual([NAVY_PIER]);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('expires entries after the TTL', async () => {
    let clock = 50_000;
    const { provider, search } = spyProvider();
    const cached = withSearchCache(provider, { max: 10, ttlMs: 1000, now: () => clock });
    await cached.search('navy', LOOP);
    clock = 50_999;
    await cached.search('navy', LOOP);
    expect(search).toHaveBeenCalledTimes(1);
    clock = 51_001;
    await cached.search('navy', LOOP);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('passes lookups through uncached, so saved places stay current', async () => {
    const { provider, lookup } = spyProvider();
    const cached = withSearchCache(provider, options);
    await cached.lookup(['I-PIER']);
    expect(await cached.lookup(['I-PIER'])).toEqual([NAVY_PIER]);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('passes directions through uncached and keeps the provider name', async () => {
    const { provider, directions } = spyProvider();
    const cached = withSearchCache(provider, options);
    await cached.directions(LOOP, LOOP, TransportType.Walking);
    await cached.directions(LOOP, LOOP, TransportType.Walking);
    expect(directions).toHaveBeenCalledTimes(2);
    expect(cached.name).toBe(MapsProviderKind.Fake);
  });
});
