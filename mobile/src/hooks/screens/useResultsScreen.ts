import { useSnapshotAge } from '@/hooks/useSnapshotAge';
import { useResultsScene } from '@/hooks/map/useResultsScene';
import { useTripPlan } from '@/hooks/queries/useTripPlan';
import { ApiFailureKind, toApiFailure } from '@/services/api/errors';
import { useCurrentPosition, useLocationPermission } from '@/stores/locationStore';
import { useSettings } from '@/stores/settingsStore';
import type { JourneyRequest } from '@/types/journeyTypes';
import { resultViewFor } from '@/utils/results/resultView';

export function useResultsScreen(request: JourneyRequest) {
  const minBikes = useSettings((state) => state.minBikes);
  const minDocks = useSettings((state) => state.minDocks);
  const position = useCurrentPosition();
  const permission = useLocationPermission().status;
  const snapshotAge = useSnapshotAge();
  const plan = useTripPlan(request, minBikes, minDocks);

  const failure = plan.isError ? toApiFailure({ thrown: plan.error }) : null;
  const trip = failure ? null : (plan.data ?? null);
  const view = trip ? resultViewFor(trip, request, position) : null;
  const unreachable = failure !== null && failure.kind !== ApiFailureKind.NoUsableStation;
  useResultsScene({ request, trip, view, dimmed: unreachable });

  const stale = trip !== null && (snapshotAge?.stale ?? trip.snapshot.stale);

  return {
    failure,
    minBikes,
    minDocks,
    permission,
    plan,
    position,
    snapshotAge,
    stale,
    trip,
    view,
  };
}
