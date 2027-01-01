import type { LatLng } from '@chidock/shared/mobile';
import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import { MAX_SAVED_PLACES, MAX_SAVED_PLACE_NAME_LENGTH } from '@/constants';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import { savedPlaceSchema, type SavedPlace } from '@/types/savedPlace';
import type { SavedDestination, SavedPlaceNameError } from '@/types/savedPlaceTypes';
import { buildSavedDestination, findSavedPlace } from '@/utils/savedPlaces/savedPlaceMatch';
import { validateSavedPlaceName } from '@/utils/savedPlaces/savedPlaceName';

export const SAVED_PLACES_KEY = 'chidock.savedPlaces.v1';

export enum SavedPlaceStoreError {
  Limit = 'limit',
  Duplicate = 'duplicate',
  NotFound = 'not_found',
}

export type SavedPlaceResult =
  | { ok: true; savedPlace: SavedDestination }
  | { ok: false; error: SavedPlaceNameError | SavedPlaceStoreError };

interface SavedPlacesData {
  savedPlaces: SavedDestination[];
}

export interface SavedPlacesState extends SavedPlacesData {
  addSavedPlace: (place: SavedPlace) => SavedPlaceResult;
  renameSavedPlace: (id: string, name: string) => SavedPlaceResult;
  deleteSavedPlace: (id: string) => void;
}

export interface SavedPlacesStoreOptions {
  now?: () => Date;
}

const savedPlacesSchema = z.object({
  savedPlaces: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(MAX_SAVED_PLACE_NAME_LENGTH),
        place: savedPlaceSchema,
        createdAt: z.iso.datetime(),
      }),
    )
    .max(MAX_SAVED_PLACES),
});

const persistOptions: PersistOptions<SavedPlacesState, SavedPlacesData> = {
  name: SAVED_PLACES_KEY,
  version: PERSISTED_VERSION,
  storage: createValidatedStorage<SavedPlacesData>(savedPlacesSchema),
  partialize: ({ savedPlaces }) => ({ savedPlaces }),
};

export function createSavedPlacesStore({ now = () => new Date() }: SavedPlacesStoreOptions = {}) {
  return create<SavedPlacesState>()(
    persist(
      (set, get) => ({
        savedPlaces: [],

        addSavedPlace: (place) => {
          const current = get().savedPlaces;
          if (findSavedPlace(current, place)) {
            return { ok: false, error: SavedPlaceStoreError.Duplicate };
          }
          if (current.length >= MAX_SAVED_PLACES) {
            return { ok: false, error: SavedPlaceStoreError.Limit };
          }

          const savedPlace = buildSavedDestination(place, randomUUID(), now());
          set(({ savedPlaces }) => ({ savedPlaces: [...savedPlaces, savedPlace] }));
          return { ok: true, savedPlace };
        },

        renameSavedPlace: (id, name) => {
          const error = validateSavedPlaceName(name);
          if (error) return { ok: false, error };

          const existing = get().savedPlaces.find((savedPlace) => savedPlace.id === id);
          if (!existing) return { ok: false, error: SavedPlaceStoreError.NotFound };

          const savedPlace = { ...existing, name: name.trim() };
          set(({ savedPlaces }) => ({
            savedPlaces: savedPlaces.map((item) => (item.id === id ? savedPlace : item)),
          }));
          return { ok: true, savedPlace };
        },

        deleteSavedPlace: (id) =>
          set(({ savedPlaces }) => ({
            savedPlaces: savedPlaces.filter((savedPlace) => savedPlace.id !== id),
          })),
      }),
      persistOptions,
    ),
  );
}

export const useSavedPlacesStore = createSavedPlacesStore();

export const useSavedPlaces = (): SavedDestination[] =>
  useSavedPlacesStore((state) => state.savedPlaces);

export const useSavedPlace = (id: string): SavedDestination | undefined =>
  useSavedPlacesStore((state) => state.savedPlaces.find((savedPlace) => savedPlace.id === id));

export const useSavedPlaceAt = (target: LatLng | null): SavedDestination | undefined =>
  useSavedPlacesStore((state) => (target ? findSavedPlace(state.savedPlaces, target) : undefined));
