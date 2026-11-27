import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

export const PERSISTED_VERSION = 1;

/**
 * AsyncStorage for Zustand's persist middleware. A missing key, unreadable storage, bad JSON,
 * or data failing the schema loads as nothing, so the store keeps its defaults.
 */
export function createValidatedStorage<S>(stateSchema: z.ZodType<S>): PersistStorage<S> {
  const envelope = z.object({ version: z.literal(PERSISTED_VERSION), state: stateSchema });

  return {
    async getItem(name): Promise<StorageValue<S> | null> {
      try {
        const raw = await AsyncStorage.getItem(name);
        if (raw === null) {
          return null;
        }
        const parsed = envelope.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    setItem(name, value) {
      // A failed write keeps the in-memory value; the next change writes again.
      return AsyncStorage.setItem(name, JSON.stringify(value)).catch(() => undefined);
    },
    removeItem(name) {
      return AsyncStorage.removeItem(name).catch(() => undefined);
    },
  };
}
