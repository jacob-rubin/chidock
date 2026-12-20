import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import { validateName } from '@/utils/commutes/commuteName';
import { buildCommute, renamedCommute } from '@/utils/commutes/commuteRecord';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants/commuteLimits';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import type { Commute, CommuteNameError, NewCommute } from '@/types/commuteTypes';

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

const persistOptions: PersistOptions<CommutesState, CommutesData> = {
  name: COMMUTES_KEY,
  version: PERSISTED_VERSION,
  storage: createValidatedStorage<CommutesData>(commutesSchema),
  partialize: ({ commutes }) => ({ commutes }),
};

export function createCommutesStore({ now = () => new Date() }: CommutesStoreOptions = {}) {
  return create<CommutesState>()(
    persist(
      (set, get) => ({
        commutes: [],

        addCommute: (input) => {
          const full = get().commutes.length >= MAX_COMMUTES;
          const error = validateName(input.name) ?? (full ? CommuteStoreError.Limit : null);
          if (error) return { ok: false, error };

          const commute = buildCommute(input, randomUUID(), now());
          set(({ commutes }) => ({ commutes: [...commutes, commute] }));
          return { ok: true, commute };
        },

        renameCommute: (id, name) => {
          const error = validateName(name);
          if (error) return { ok: false, error };

          const existing = get().commutes.find((commute) => commute.id === id);
          if (!existing) return { ok: false, error: CommuteStoreError.NotFound };

          const commute = renamedCommute(existing, name);
          set(({ commutes }) => ({ commutes: commutes.map((c) => (c.id === id ? commute : c)) }));
          return { ok: true, commute };
        },

        deleteCommute: (id) =>
          set(({ commutes }) => ({ commutes: commutes.filter((commute) => commute.id !== id) })),
      }),
      persistOptions,
    ),
  );
}

export const useCommutesStore = createCommutesStore();

export const useCommutes = (): Commute[] => useCommutesStore((state) => state.commutes);

export const useCommute = (id: string): Commute | undefined =>
  useCommutesStore((state) => state.commutes.find((commute) => commute.id === id));
