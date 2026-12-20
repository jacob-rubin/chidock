import { router } from 'expo-router';
import { useEffect } from 'react';
import { loadActiveTrip } from '@/services/storage/activeTripStorage';
import { useJourney } from '@/stores/journeyStore';
import { useTripStore } from '@/stores/tripStore';
import { TripEventType } from '@/types/trip/tripTypes';
import { dispatchTrip } from './useTripController';

/** Reopens trip mode after iOS closed the app mid-trip; the relaunch counts as a return. */
export function useTripResume(): void {
  useEffect(() => {
    let cancelled = false;
    void loadActiveTrip(Date.now()).then((trip) => {
      if (cancelled || !trip || useTripStore.getState().trip) {
        return;
      }
      useTripStore.getState().begin(trip);
      useJourney.getState().setRequest(trip.request);
      dispatchTrip({ type: TripEventType.Foregrounded, position: null, at: Date.now() });
      router.push('/trip');
    });
    return () => {
      cancelled = true;
    };
  }, []);
}
