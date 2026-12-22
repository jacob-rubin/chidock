import { DEFAULT_THRESHOLD, MAX_THRESHOLD, MIN_THRESHOLD } from '@chidock/shared/mobile';
import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createValidatedStorage, PERSISTED_VERSION } from '@/services/storage/validatedStorage';
import { DistanceUnit } from '@/types/distanceUnit';

export const SETTINGS_KEY = 'chidock.settings.v1';

export interface SettingsData {
  minBikes: number;
  minDocks: number;
  welcomeSeen: boolean;
  distanceUnit: DistanceUnit;
}

export interface SettingsState extends SettingsData {
  setMinBikes: (n: number) => void;
  setMinDocks: (n: number) => void;
  setDistanceUnit: (unit: DistanceUnit) => void;
  markWelcomeSeen: () => void;
}

export const DEFAULT_SETTINGS: SettingsData = {
  minBikes: DEFAULT_THRESHOLD,
  minDocks: DEFAULT_THRESHOLD,
  welcomeSeen: false,
  distanceUnit: DistanceUnit.Imperial,
};

const thresholdSchema = z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD);

const settingsSchema = z.object({
  minBikes: thresholdSchema,
  minDocks: thresholdSchema,
  welcomeSeen: z.boolean(),
  distanceUnit: z.enum(DistanceUnit).default(DistanceUnit.Imperial),
});

function clampThreshold(n: number, current: number): number {
  if (Number.isNaN(n)) {
    return current;
  }
  return Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, Math.round(n)));
}

export function createSettingsStore() {
  return create<SettingsState>()(
    persist(
      (set) => ({
        ...DEFAULT_SETTINGS,
        setMinBikes: (n) => set((state) => ({ minBikes: clampThreshold(n, state.minBikes) })),
        setMinDocks: (n) => set((state) => ({ minDocks: clampThreshold(n, state.minDocks) })),
        setDistanceUnit: (distanceUnit) => set({ distanceUnit }),
        markWelcomeSeen: () => set({ welcomeSeen: true }),
      }),
      {
        name: SETTINGS_KEY,
        version: PERSISTED_VERSION,
        storage: createValidatedStorage<SettingsData>(settingsSchema),
        partialize: ({ minBikes, minDocks, welcomeSeen, distanceUnit }): SettingsData => ({
          minBikes,
          minDocks,
          welcomeSeen,
          distanceUnit,
        }),
      },
    ),
  );
}

export const useSettings = createSettingsStore();

export const useDistanceUnit = (): DistanceUnit => useSettings((state) => state.distanceUnit);
