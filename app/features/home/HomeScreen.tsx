import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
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
    <View style={styles.screen} pointerEvents="box-none">
      <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <View style={styles.searchRow} pointerEvents="box-none">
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
        <View style={styles.center} pointerEvents="box-none">
          <ServerErrorCard
            failure={toApiFailure({ thrown: nearby.error })}
            onRetry={refetch}
            retrying={nearby.isFetching}
          />
        </View>
      ) : (
        <View
          style={[styles.bottom, { paddingBottom: insets.bottom + layout.panelInset }]}
          pointerEvents="box-none"
        >
          <View style={styles.pillSlot} pointerEvents="box-none">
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    gap: layout.controlGap,
    paddingHorizontal: layout.screenMargin,
  },
  searchRow: {
    flexDirection: 'row',
    gap: layout.controlGap,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  bottom: {
    alignItems: 'flex-end',
    bottom: 0,
    flexDirection: 'row',
    gap: layout.controlGap,
    left: 0,
    paddingHorizontal: layout.screenMargin,
    position: 'absolute',
    right: 0,
  },
  pillSlot: {
    flex: 1,
    flexDirection: 'row',
  },
});
