import { z } from 'zod';
import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import { savedPlaceSchema } from '@/services/storage/savedPlaceSchema';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import type { SavedPlace } from '@/types/commuteTypes';
import { withoutPlace, withRecentPlace } from '@/utils/search/recentPlaces';

export const RECENT_PLACES_KEY = 'chidock.recentPlaces.v1';

interface RecentPlacesData {
  /** Newest first. */
  places: SavedPlace[];
}

export interface RecentPlacesState extends RecentPlacesData {
  addRecentPlace: (place: SavedPlace) => void;
  deleteRecentPlace: (place: SavedPlace) => void;
}

const persistOptions: PersistOptions<RecentPlacesState, RecentPlacesData> = {
  name: RECENT_PLACES_KEY,
  version: PERSISTED_VERSION,
  storage: createValidatedStorage<RecentPlacesData>(
    z.object({ places: z.array(savedPlaceSchema) }),
  ),
  partialize: ({ places }) => ({ places }),
};

export function createRecentPlacesStore() {
  return create<RecentPlacesState>()(
    persist(
      (set) => ({
        places: [],

        addRecentPlace: (place) => {
          // Place search can return an empty name, which the schema rejects on the next launch.
          if (place.label === '') return;
          set(({ places }) => ({ places: withRecentPlace(places, place) }));
        },

        deleteRecentPlace: (place) =>
          set(({ places }) => ({ places: withoutPlace(places, place) })),
      }),
      persistOptions,
    ),
  );
}

export const useRecentPlacesStore = createRecentPlacesStore();

export const useRecentPlaces = (): SavedPlace[] => useRecentPlacesStore((state) => state.places);
