import { useMemo } from 'react';
import { usePublishedScene } from './usePublishedScene';
import type { JourneyRequest } from '@/types/journeyTypes';
import type { Trip } from '@/services/api/types';
import { markersFor, routesFor, cameraFor } from '@/utils/map/routeScene';

export function useRouteScene(trip: Trip, request: JourneyRequest): void {
  const routes = useMemo(() => routesFor(trip), [trip]);
  const markers = useMemo(() => markersFor(trip, request), [trip, request]);
  const camera = useMemo(() => cameraFor(trip), [trip]);
  usePublishedScene({ markers, routes, camera, dimmed: false });
}
