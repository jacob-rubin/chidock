import { LOOP } from '@/constants/mapCenter';
import { useHomeScene } from '@/hooks/map/useHomeScene';
import { useNearbyStations } from '@/hooks/queries/useNearbyStations';
import { useSnapshotAge } from '@/hooks/useSnapshotAge';
import { toApiFailure } from '@/services/api/errors';
import type { Station } from '@/services/api/types';
import { useCommutes } from '@/stores/commutesStore';
import { useCurrentPosition, useLocationPermission } from '@/stores/locationStore';
import { useSettings } from '@/stores/settingsStore';
import { summaryFor } from '@/utils/home/homeLogic';

const NO_STATIONS: readonly Station[] = [];

export function useHomeScreen() {
  const permission = useLocationPermission().status;
  const position = useCurrentPosition();
  const minBikes = useSettings((state) => state.minBikes);
  const commutes = useCommutes();
  const snapshotAge = useSnapshotAge();
  const nearby = useNearbyStations(position ?? LOOP);

  const stations = nearby.data?.stations ?? NO_STATIONS;
  const failure = nearby.isError ? toApiFailure({ thrown: nearby.error }) : null;
  const recenter = useHomeScene({
    stations,
    position,
    minBikes,
    stale: snapshotAge?.stale ?? false,
    failed: failure !== null,
  });

  return {
    commutes,
    failure,
    permission,
    position,
    recenter,
    refetch: () => void nearby.refetch(),
    retrying: nearby.isFetching,
    snapshotAge,
    summary: failure ? null : summaryFor({ stations, position, minBikes, snapshotAge }),
  };
}
