import type { LatLng, StationMode } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { api } from '@/services/api/client';
import { clearActiveTrip, saveActiveTrip } from '@/services/storage/activeTripStorage';
import { recheckStation } from '@/services/trip/stationRecheck';
import { useJourney } from '@/stores/journeyStore';
import { useLocationStore } from '@/stores/locationStore';
import { useFollowingRider, useTripStore } from '@/stores/tripStore';
import {
  TripEffectKind,
  TripEventType,
  type TripEffect,
  type TripEvent,
} from '@/types/trip/tripTypes';
import { startTrip } from '@/utils/trip/tripMachine';

/** A location older than this (such as iOS's cached last position) never moves the trip on. */
const FRESH_LOCATION_MS = 30_000;

const rechecking = new Map<StationMode, symbol>();

function isFresh(locatedAt: number | null): boolean {
  return locatedAt !== null && Date.now() - locatedAt <= FRESH_LOCATION_MS;
}

function freshPosition(): LatLng | null {
  const { position, locatedAt } = useLocationStore.getState();
  return isFresh(locatedAt) ? position : null;
}

function recheck(mode: StationMode, manual: boolean): void {
  const { trip, session } = useTripStore.getState();
  if (!trip || rechecking.get(mode) === session) {
    return;
  }
  rechecking.set(mode, session);
  void recheckStation(trip, mode, manual, { api, position: freshPosition(), now: Date.now })
    .then((event) => {
      if (useTripStore.getState().session === session) {
        dispatchTrip(event);
      }
    })
    .finally(() => {
      if (rechecking.get(mode) === session) {
        rechecking.delete(mode);
      }
    });
}

function endTrip(): void {
  router.dismissTo('/');
  void clearActiveTrip();
  useJourney.getState().clear();
  useTripStore.getState().clear();
}

function run(effects: readonly TripEffect[]): void {
  for (const effect of effects) {
    switch (effect.kind) {
      case TripEffectKind.Recheck:
        recheck(effect.mode, effect.manual);
        break;
      case TripEffectKind.Persist: {
        const trip = useTripStore.getState().trip;
        if (trip) {
          void saveActiveTrip(trip);
        }
        break;
      }
      case TripEffectKind.Arrived:
        router.replace('/arrived');
        break;
      case TripEffectKind.Ended:
        endTrip();
        break;
    }
  }
}

/** Applies a trip event and performs what it asks for: rechecks, saving, and navigation. */
export function dispatchTrip(event: TripEvent): void {
  run(useTripStore.getState().dispatch(event));
}

/** Starts trip mode from the route the rider chose; false when that route has no ride in it. */
export function startTripFromJourney(): boolean {
  if (useTripStore.getState().trip) {
    return true;
  }
  const { request, selectedTrip } = useJourney.getState();
  const started = request && selectedTrip ? startTrip(selectedTrip, request, Date.now()) : null;
  if (!started) {
    return false;
  }
  useTripStore.getState().begin(started.trip);
  run(started.effects);
  return true;
}

/** Feeds fresh positions, returns to the app, and saved commutes into the active trip. */
export function useTripController(): LatLng | null {
  const guidancePosition = useTripStore((state) => state.guidancePosition);
  const following = useFollowingRider();
  const position = useLocationStore((state) => state.position);
  const locatedAt = useLocationStore((state) => state.locatedAt);
  const commuteId = useJourney((state) => state.request?.commuteId ?? null);

  useEffect(() => {
    if (following && position && isFresh(locatedAt)) {
      dispatchTrip({ type: TripEventType.PositionUpdated, position, at: Date.now() });
    }
  }, [following, position, locatedAt]);

  useEffect(() => {
    let wentAway = false;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        wentAway = true;
      } else if (next === 'active' && wentAway) {
        wentAway = false;
        dispatchTrip({
          type: TripEventType.Foregrounded,
          position: freshPosition(),
          at: Date.now(),
        });
      }
    });
    return () => subscription.remove();
  }, []);

  // The save sheet records the commute on the journey; keep it with the trip for a relaunch.
  useEffect(() => {
    if (commuteId && useTripStore.getState().trip?.request.commuteId !== commuteId) {
      dispatchTrip({ type: TripEventType.CommuteSaved, commuteId });
    }
  }, [commuteId]);

  return guidancePosition;
}
