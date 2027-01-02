import { router, useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapCamera } from '@/hooks/map/useMapCamera';
import { useMapPadding } from '@/hooks/map/useMapPadding';
import { useHomeScene } from '@/hooks/map/useHomeScene';
import { useNearbyStations } from '@/hooks/queries/useNearbyStations';
import { toApiFailure } from '@/services/api/errors';
import type { Station } from '@/services/api/types';
import { useCommutes } from '@/stores/commutesStore';
import { useChicagoLocation } from '@/stores/locationStore';
import { useMapScene } from '@/stores/mapStore';
import { useSettings } from '@/stores/settingsStore';
import { summaryFor } from '@/utils/home/homeLogic';
import { formatAge } from '@/utils/format';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { PlanPurpose } from '@/types/planTypes';
import type { Commute } from '@/types/commuteTypes';
import { layout } from '@/theme/layout';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ServerErrorCard } from '@/components/ui/ServerErrorCard';
import { CommuteChips } from '@/components/home/CommuteChips';
import { SearchBar } from '@/components/home/SearchBar';
import { StationPreviewPanel } from '@/components/home/StationPreviewPanel';
import { SummaryPill } from '@/components/home/SummaryPill';

const NO_STATIONS: readonly Station[] = [];

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const reserveMapBottom = useMapPadding(insets.bottom + layout.panelInset);
  const location = useChicagoLocation();
  const { position, outsideChicago, canUseLocation } = location;
  const { nearbyCenter, camera, recenter } = useMapCamera(location);
  const minBikes = useSettings((state) => state.minBikes);
  const commutes = useCommutes();
  const setRequest = useJourney((state) => state.setRequest);
  const nearby = useNearbyStations(nearbyCenter);
  const focused = useIsFocused();
  const selectedNearbyStationId = useMapScene((state) => state.selectedNearbyStationId);

  const stations = nearby.data?.stations ?? NO_STATIONS;
  const snapshot = nearby.data?.snapshot ?? null;
  const failure = nearby.isError ? toApiFailure({ thrown: nearby.error }) : null;
  const selectedStation =
    stations.find((station) => station.id === selectedNearbyStationId) ?? null;

  useEffect(() => {
    if (!focused || failure || (selectedNearbyStationId && !selectedStation)) {
      useMapScene.getState().clearNearbyStation();
    }
  }, [focused, failure, selectedNearbyStationId, selectedStation]);

  useHomeScene({
    stations,
    camera,
    minBikes,
    stale: snapshot?.stale ?? false,
    failed: failure !== null,
  });
  const summary = nearby.isPlaceholderData
    ? null
    : summaryFor({ stations, position, minBikes, snapshot });
  const refetch = () => void nearby.refetch();

  const openSearch = () => router.push(canUseLocation ? '/search' : '/plan');

  const openCommute = ({ id, origin, destination }: Commute) => {
    setRequest({ origin: { kind: OriginKind.Commute, ...origin }, destination, commuteId: id });
    router.push('/results');
  };

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View
        className="gap-[10px] px-[16px]"
        pointerEvents="box-none"
        style={{ paddingTop: insets.top + 4 }}
      >
        <View className="flex-row gap-[10px]" pointerEvents="box-none">
          <SearchBar onPress={openSearch} />
          <IconButton
            icon={IconName.Sliders}
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
          />
        </View>
        {outsideChicago && !failure ? (
          <Banner
            tone={BannerTone.Info}
            icon={IconName.Pin}
            title="You're outside Chicago"
            body="Showing bikes in the Loop. Pick a start and destination to plan a ride."
          />
        ) : null}
        {snapshot?.stale && !failure ? (
          <Banner
            tone={BannerTone.Warning}
            icon={IconName.Clock}
            title="Data may be outdated"
            body={`Station counts last updated ${formatAge(snapshot.ageSeconds)}`}
            actionIcon={IconName.Refresh}
            actionAccessibilityLabel="Refresh station data"
            onAction={refetch}
          />
        ) : null}
        {failure ? null : (
          <CommuteChips
            commutes={commutes}
            onOpen={openCommute}
            onAdd={() =>
              router.push({ pathname: '/plan', params: { purpose: PlanPurpose.Commute } })
            }
          />
        )}
      </View>

      {failure ? (
        <View className="flex-1 justify-center px-[24px]" pointerEvents="box-none">
          <ServerErrorCard failure={failure} onRetry={refetch} retrying={nearby.isFetching} />
        </View>
      ) : selectedStation ? (
        <StationPreviewPanel
          station={selectedStation}
          onClose={() => useMapScene.getState().clearNearbyStation()}
        />
      ) : (
        <View
          testID="home-bottom-controls"
          className="absolute left-0 right-0 flex-row items-end gap-[10px] px-[16px]"
          pointerEvents="box-none"
          style={{ bottom: insets.bottom + layout.panelInset }}
          onLayout={reserveMapBottom}
        >
          <View className="flex-1 flex-row" pointerEvents="box-none">
            {summary ? <SummaryPill {...summary} /> : null}
          </View>
          {position ? (
            <IconButton icon={IconName.Locate} accessibilityLabel="Locate me" onPress={recenter} />
          ) : null}
        </View>
      )}
    </View>
  );
}
