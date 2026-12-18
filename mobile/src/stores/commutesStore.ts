import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  endLabels,
  labelsFromName,
  type CommuteNameError,
  validateName,
} from '@/utils/commutes/commuteName';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants/commuteLimits';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import type { Commute, NewCommute } from '@/types/commuteTypes';

export const COMMUTES_KEY = 'chidock.commutes.v1';

export enum CommuteStoreError {
  Limit = 'limit',
  NotFound = 'not_found',
}

export type CommuteResult =
  { ok: true; commute: Commute } | { ok: false; error: CommuteNameError | CommuteStoreError };

interface CommutesData {
  commutes: Commute[];
}

export interface CommutesState extends CommutesData {
  addCommute: (input: NewCommute) => CommuteResult;
  renameCommute: (id: string, name: string) => CommuteResult;
  deleteCommute: (id: string) => void;
}

export interface CommutesStoreOptions {
  now?: () => Date;
}

const placeSchema = z.object({
  label: z.string().min(1),
  detail: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const commutesSchema = z.object({
  commutes: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(MAX_COMMUTE_NAME_LENGTH),
        origin: placeSchema,
        destination: placeSchema,
        createdAt: z.iso.datetime(),
      }),
    )
    .max(MAX_COMMUTES),
});

export function createCommutesStore({ now = () => new Date() }: CommutesStoreOptions = {}) {
  return create<CommutesState>()(
    persist(
      (set, get) => ({
        commutes: [],
        addCommute: (input) => {
          const error = validateName(input.name);
          if (error) {
            return { ok: false, error };
          }
          if (get().commutes.length >= MAX_COMMUTES) {
            return { ok: false, error: CommuteStoreError.Limit };
          }
          const labels = endLabels(input);
          const commute: Commute = {
            id: randomUUID(),
            name: input.name.trim(),
            origin: {
              label: labels.origin,
              detail: input.origin.detail,
              lat: input.origin.lat,
              lng: input.origin.lng,
            },
            destination: {
              label: labels.destination,
              detail: input.destination.detail,
              lat: input.destination.lat,
              lng: input.destination.lng,
            },
            createdAt: now().toISOString(),
          };
          set((state) => ({
            commutes: [...state.commutes, commute].sort((a, b) =>
              a.createdAt.localeCompare(b.createdAt),
            ),
          }));
          return { ok: true, commute };
        },
        renameCommute: (id, name) => {
          const error = validateName(name);
          if (error) {
            return { ok: false, error };
          }
          const existing = get().commutes.find((commute) => commute.id === id);
          if (!existing) {
            return { ok: false, error: CommuteStoreError.NotFound };
          }
          const trimmed = name.trim();
          // Only an "A → B" name relabels the ends; a plain name keeps the labels.
          const labels = labelsFromName(trimmed);
          const commute: Commute = labels
            ? {
                ...existing,
                name: trimmed,
                origin: { ...existing.origin, label: labels.origin },
                destination: { ...existing.destination, label: labels.destination },
              }
            : { ...existing, name: trimmed };
          set((state) => ({ commutes: state.commutes.map((c) => (c.id === id ? commute : c)) }));
          return { ok: true, commute };
        },
        deleteCommute: (id) =>
          set((state) => ({ commutes: state.commutes.filter((commute) => commute.id !== id) })),
      }),
      {
        name: COMMUTES_KEY,
        version: PERSISTED_VERSION,
        storage: createValidatedStorage<CommutesData>(commutesSchema),
        partialize: ({ commutes }): CommutesData => ({ commutes }),
      },
    ),
  );
}

export const useCommutesStore = createCommutesStore();

export const useCommutes = (): Commute[] => useCommutesStore((state) => state.commutes);

export const useCommute = (id: string): Commute | undefined =>
  useCommutesStore((state) => state.commutes.find((commute) => commute.id === id));

export const addCommute = (input: NewCommute) => useCommutesStore.getState().addCommute(input);

export const renameCommute = (id: string, name: string) =>
  useCommutesStore.getState().renameCommute(id, name);

export const deleteCommute = (id: string) => useCommutesStore.getState().deleteCommute(id);
