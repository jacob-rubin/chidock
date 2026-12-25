import { z } from 'zod';
import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import type { PlaceDetails } from '@/types/placeDetails';
import { withRecentId } from '@/utils/search/recentPlaces';

export const RECENT_PLACES_KEY = 'chidock.recentPlaces.v2';

interface RecentPlacesData {
  /** Apple Place IDs, newest first. Apple doesn't allow keeping the names or locations. */
  ids: string[];
}

export interface RecentPlacesState extends RecentPlacesData {
  /** Does nothing for a place without an ID, because there is nothing to look up later. */
  addRecentPlace: (place: PlaceDetails) => void;
  deleteRecentPlace: (id: string) => void;
}

const persistOptions: PersistOptions<RecentPlacesState, RecentPlacesData> = {
  name: RECENT_PLACES_KEY,
  version: PERSISTED_VERSION,
  storage: createValidatedStorage<RecentPlacesData>(z.object({ ids: z.array(z.string().min(1)) })),
  partialize: ({ ids }) => ({ ids }),
};

export function createRecentPlacesStore() {
  return create<RecentPlacesState>()(
    persist(
      (set) => ({
        ids: [],

        addRecentPlace: ({ id }) => {
          if (id) set(({ ids }) => ({ ids: withRecentId(ids, id) }));
        },

        deleteRecentPlace: (id) => set(({ ids }) => ({ ids: ids.filter((other) => other !== id) })),
      }),
      persistOptions,
    ),
  );
}

export const useRecentPlacesStore = createRecentPlacesStore();

export const useRecentPlaceIds = (): string[] => useRecentPlacesStore((state) => state.ids);
