import type { LatLng } from '@chidock/shared';
import { LRUCache } from 'lru-cache';

import type { MapsProvider, Place } from './types.js';

export interface SearchCacheOptions {
  max: number;
  ttlMs: number;
  /** Clock in milliseconds; defaults to performance.now(). */
  now?: () => number;
}

export const DEFAULT_SEARCH_CACHE: SearchCacheOptions = { max: 5000, ttlMs: 24 * 3600 * 1000 };

const normalize = (q: string): string => q.trim().toLowerCase().replace(/\s+/g, ' ');

/** About 100 m of rounding, so nearby searches share an entry. */
const cacheKey = (q: string, near: LatLng): string =>
  `${normalize(q)}|${near.lat.toFixed(3)},${near.lng.toFixed(3)}`;

/** Caches successful searches only; directions depend on live origins and are never cached. */
export function withSearchCache(provider: MapsProvider, options: SearchCacheOptions): MapsProvider {
  const cache = new LRUCache<string, Place[]>({
    max: options.max,
    ttl: options.ttlMs,
    // lru-cache otherwise reuses its clock reading for 1 ms, hiding an injected clock's jumps.
    ...(options.now ? { perf: { now: options.now }, ttlResolution: 0 } : {}),
  });
  return {
    name: provider.name,
    async search(q, near) {
      const key = cacheKey(q, near);
      const hit = cache.get(key);
      if (hit) return hit;
      const places = await provider.search(q, near);
      cache.set(key, places);
      return places;
    },
    // Apple's details can change, so saved places are always looked up again.
    lookup: (ids) => provider.lookup(ids),
    directions: (from, to, transport) => provider.directions(from, to, transport),
  };
}
