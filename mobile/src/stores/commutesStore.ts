import { randomUUID } from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';
import { persist, type PersistOptions } from 'zustand/middleware';
import { validateName } from '@/utils/commutes/commuteName';
import { buildCommute } from '@/utils/commutes/commuteRecord';
import { MAX_COMMUTES, MAX_COMMUTE_NAME_LENGTH } from '@/constants';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import type { Commute, CommuteNameError, NewCommute } from '@/types/commuteTypes';
import { savedPlaceSchema } from '@/types/savedPlace';

export const COMMUTES_KEY = 'chidock.commutes.v2';

export enum CommuteStoreError {
  Limit = 'limit',
  NotFound = 'not_found',
  /** A place has neither a Place ID nor typed words, so there is nothing the phone may keep. */
  UnsavablePlace = 'unsavable_place',
}

const saveProblems: Partial<Record<CommuteNameError | CommuteStoreError, string>> = {
  [CommuteStoreError.Limit]: `You can save up to ${MAX_COMMUTES} commutes.`,
  [CommuteStoreError.UnsavablePlace]:
    "One of these places can't be saved. Search for it again and choose it from the list.",
};

/** What to tell the rider when a commute can't be saved. Name errors only disable the button. */
export const saveProblem = (error: CommuteNameError | CommuteStoreError): string | null =>
  saveProblems[error] ?? null;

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

const commutesSchema = z.object({
  commutes: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(MAX_COMMUTE_NAME_LENGTH),
        origin: savedPlaceSchema,
        destination: savedPlaceSchema,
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
          if (!commute) return { ok: false, error: CommuteStoreError.UnsavablePlace };
          set(({ commutes }) => ({ commutes: [...commutes, commute] }));
          return { ok: true, commute };
        },

        renameCommute: (id, name) => {
          const error = validateName(name);
          if (error) return { ok: false, error };

          const existing = get().commutes.find((commute) => commute.id === id);
          if (!existing) return { ok: false, error: CommuteStoreError.NotFound };

          const commute = { ...existing, name: name.trim() };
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
