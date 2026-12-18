import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHomeScreen } from '@/hooks/screens/useHomeScreen';
import { formatAge } from '@/utils/format';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationPermission } from '@/types/locationPermission';
import { PlanPurpose } from '@/types/planTypes';
import type { Commute } from '@/types/commuteTypes';
import { layout } from '@/theme/layout';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ServerErrorCard } from '@/components/ui/ServerErrorCard';
import { CommuteChips } from '@/components/home/CommuteChips';
import { SearchBar } from '@/components/home/SearchBar';
import { SummaryPill } from '@/components/home/SummaryPill';

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const {
    commutes,
    failure,
    permission,
    position,
    recenter,
    refetch,
    retrying,
    snapshotAge,
    summary,
  } = useHomeScreen();
  const setRequest = useJourney((state) => state.setRequest);

  const openSearch = () =>
    router.push(permission === LocationPermission.Granted ? '/search' : '/plan');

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
          {failure ? null : (
            <IconButton
              icon={IconName.Sliders}
              accessibilityLabel="Settings"
              onPress={() => router.push('/settings')}
            />
          )}
        </View>
        {snapshotAge?.stale && !failure ? (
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
          <ServerErrorCard failure={failure} onRetry={refetch} retrying={retrying} />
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
