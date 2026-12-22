import { useMemo } from 'react';
import { usePublishedScene } from './usePublishedScene';
import { useDistanceUnit } from '@/stores/settingsStore';
import type { JourneyRequest } from '@/types/journeyTypes';
import type { Trip } from '@/services/api/types';
import type { ResultView } from '@/utils/results/resultView';
import { awayLabel, markersFor, routesFor, cameraFor } from '@/utils/map/resultsScene';

export interface ResultsSceneInput {
  request: JourneyRequest;
  trip: Trip | null;
  view: ResultView | null;
  dimmed: boolean;
}

export function useResultsScene({ request, trip, view, dimmed }: ResultsSceneInput): void {
  const unit = useDistanceUnit();
  const kind = view?.kind ?? null;
  const label = view?.commuteAway ? awayLabel(view.commuteAway, unit) : undefined;

  const markers = useMemo(
    () => (dimmed ? [] : markersFor(request, trip, kind, label)),
    [dimmed, request, trip, kind, label],
  );
  const routes = useMemo(() => (dimmed ? [] : routesFor(trip, kind)), [dimmed, trip, kind]);

  const camera = useMemo(() => cameraFor(request, trip, kind), [request, trip, kind]);
  usePublishedScene({ markers, routes, dimmed, camera });
}
