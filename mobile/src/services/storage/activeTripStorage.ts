import AsyncStorage from '@react-native-async-storage/async-storage';
import { StationMode } from '@chidock/shared/mobile';
import { z } from 'zod';
import { OriginKind } from '@/types/journeyTypes';
import {
  CheckStatus,
  HandoffTarget,
  NoticeKind,
  TripPhase,
  type ActiveTrip,
} from '@/types/trip/tripTypes';

export const ACTIVE_TRIP_KEY = 'chidock.activeTrip.v1';

/** iOS may close the app mid-trip; a trip older than this is not worth reopening. */
const RESUME_WINDOW_MS = 3 * 60 * 60 * 1000;

const latLng = z.object({ lat: z.number(), lng: z.number() });

const station = z.object({
  id: z.string(),
  name: z.string(),
  lat: z.number(),
  lng: z.number(),
  capacity: z.number(),
  bikes: z.number(),
  ebikes: z.number(),
  docks: z.number(),
  renting: z.boolean(),
  returning: z.boolean(),
  lastReportedAt: z.string(),
  distanceMeters: z.number().optional(),
  meetsThreshold: z.boolean().optional(),
});

const leg = z.object({
  kind: z.enum(['walk', 'ride']),
  from: latLng,
  to: latLng,
  distanceMeters: z.number(),
  durationSeconds: z.number(),
  polyline: z.array(z.tuple([z.number(), z.number()])),
  steps: z.array(
    z.object({ instruction: z.string(), distanceMeters: z.number(), pathIndex: z.number().int() }),
  ),
});

const place = z.object({
  /** Lets a trip reopened after a restart still be saved as a commute. */
  id: z.string().optional(),
  typed: z.string().optional(),
  label: z.string(),
  detail: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
});

const mode = z.enum(StationMode);

function perStation<T extends z.ZodType>(value: T) {
  return z.object({ [StationMode.Pickup]: value, [StationMode.Dropoff]: value });
}

const replacement = z.object({
  station,
  legs: z.tuple([leg, leg]),
  extraWalkSeconds: z.number(),
});

const notice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(NoticeKind.RidingConfirmed) }),
  z.object({
    kind: z.literal(NoticeKind.StationChanged),
    mode,
    previousName: z.string(),
    extraWalkSeconds: z.number(),
  }),
  z.object({ kind: z.literal(NoticeKind.ReplacementProposed), mode, replacement }),
  z.object({ kind: z.literal(NoticeKind.NoReplacement), mode, lookupFailed: z.boolean() }),
]);

const activeTrip = z.object({
  version: z.literal(1),
  request: z.object({
    origin: place.extend({ kind: z.enum(OriginKind) }),
    destination: place,
    commuteId: z.string().nullable(),
  }),
  minBikes: z.number().int(),
  minDocks: z.number().int(),
  pickup: station,
  dropoff: station,
  legs: z.tuple([leg, leg, leg]),
  phase: z.enum(TripPhase),
  startedAt: z.number(),
  arrivedAt: z.number().nullable(),
  pendingHandoff: z.enum(HandoffTarget).nullable(),
  nearPickup: z.boolean(),
  awaitingRideConfirmation: z.boolean(),
  checks: perStation(
    z.object({ status: z.enum(CheckStatus), checkedAt: z.number().nullable() }).nullable(),
  ),
  kept: perStation(z.boolean()),
  replaced: perStation(z.boolean()),
  notice: notice.nullable(),
}) satisfies z.ZodType<ActiveTrip>;

/** The trip stays on this phone; a failed write keeps the trip in memory until the next change. */
export async function saveActiveTrip(trip: ActiveTrip): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify(trip)).catch(() => undefined);
}

export async function clearActiveTrip(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_TRIP_KEY).catch(() => undefined);
}

/** The unfinished trip to reopen at launch; anything unreadable, finished, or old is deleted. */
export async function loadActiveTrip(now: number): Promise<ActiveTrip | null> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(ACTIVE_TRIP_KEY);
  } catch {
    return null;
  }
  if (raw === null) {
    return null;
  }

  let parsed: ReturnType<typeof activeTrip.safeParse> | null = null;
  try {
    parsed = activeTrip.safeParse(JSON.parse(raw));
  } catch {
    parsed = null;
  }
  const trip = parsed?.success ? (parsed.data as ActiveTrip) : null;
  if (!trip || trip.phase === TripPhase.Arrived || now - trip.startedAt >= RESUME_WINDOW_MS) {
    await clearActiveTrip();
    return null;
  }
  return trip;
}
