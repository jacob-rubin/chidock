import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toApiFailure } from '@/lib/api/errors';
import { useSnapshotAge } from '@/lib/api/snapshotStatus';
import { formatAge } from '@/lib/format';
import { LOOP } from '@/lib/geo/constants';
import { OriginKind, useJourney } from '@/lib/journey/journey';
import { LocationPermission, useLocationPermission } from '@/lib/location/permission';
import { useCurrentPosition } from '@/lib/location/position';
import { PlanPurpose } from '@/features/search/purpose';
import { useCommutes } from '@/lib/storage/commutesStore';
import { useSettings } from '@/lib/storage/settingsStore';
import type { Commute } from '@/lib/storage/types';
import { layout } from '@/lib/theme/layout';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ServerErrorCard } from '@/components/ui/ServerErrorCard';
import { CommuteChips } from './CommuteChips';
import { summaryFor, useNearbyStations } from './logic';
import { SearchBar } from './SearchBar';
import { SummaryPill } from './SummaryPill';
import { useHomeScene } from './useHomeScene';

const NO_STATIONS: never[] = [];

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const permission = useLocationPermission().status;
  const position = useCurrentPosition();
  const minBikes = useSettings((state) => state.minBikes);
  const commutes = useCommutes();
  const snapshotAge = useSnapshotAge();
  const nearby = useNearbyStations(position ?? LOOP);
  const setRequest = useJourney((state) => state.setRequest);

  const stations = nearby.data?.stations ?? NO_STATIONS;
  const failed = nearby.isError;
  const stale = snapshotAge?.stale ?? false;
  const recenter = useHomeScene({ stations, position, minBikes, stale, failed });
  const summary = failed ? null : summaryFor({ stations, position, minBikes, snapshotAge });

  const openSearch = () =>
    router.push(permission === LocationPermission.Granted ? '/search' : '/plan');

  const openCommute = ({ id, origin, destination }: Commute) => {
    setRequest({ origin: { kind: OriginKind.Commute, ...origin }, destination, commuteId: id });
    router.push('/results');
  };

  const refetch = () => void nearby.refetch();

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View
        className="gap-[10px] px-[16px]"
        pointerEvents="box-none"
        style={{ paddingTop: insets.top + 4 }}
      >
        <View className="flex-row gap-[10px]" pointerEvents="box-none">
          <SearchBar onPress={openSearch} />
          {failed ? null : (
            <IconButton
              icon={IconName.Sliders}
              accessibilityLabel="Settings"
              onPress={() => router.push('/settings')}
            />
          )}
        </View>
        {stale && !failed && snapshotAge ? (
          <Banner
            tone={BannerTone.Warning}
            icon={IconName.Clock}
            title="Data may be outdated"
            body={`Station counts last updated ${formatAge(snapshotAge.ageSeconds)}`}
            actionIcon={IconName.Refresh}
            actionAccessibilityLabel="Refresh station data"
            onAction={refetch}
          />
        ) : null}
        {failed ? null : (
          <CommuteChips
            commutes={commutes}
            onOpen={openCommute}
            onAdd={() =>
              router.push({ pathname: '/plan', params: { purpose: PlanPurpose.Commute } })
            }
          />
        )}
      </View>

      {failed ? (
        <View className="flex-1 justify-center px-[24px]" pointerEvents="box-none">
          <ServerErrorCard
            failure={toApiFailure({ thrown: nearby.error })}
            onRetry={refetch}
            retrying={nearby.isFetching}
          />
        </View>
      ) : (
        <View
          className="absolute bottom-0 left-0 right-0 flex-row items-end gap-[10px] px-[16px]"
          pointerEvents="box-none"
          style={{ paddingBottom: insets.bottom + layout.panelInset }}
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
