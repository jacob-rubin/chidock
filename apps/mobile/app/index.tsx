import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApi } from '../src/api/ApiProvider';
import { toApiFailure } from '../src/api/errors';
import { useSnapshotAge } from '../src/api/snapshotStatus';
import { StationMode } from '../src/api/types';
import { formatAge } from '../src/format';
import { LOOP } from '../src/geo/constants';
import { colors } from '../src/theme/colors';
import { layout } from '../src/theme/layout';
import { TextVariant } from '../src/theme/type';
import { AppText } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { GlassSurface } from '../src/ui/GlassSurface';
import { Icon, IconName } from '../src/ui/Icon';
import { IconButton } from '../src/ui/IconButton';
import { ServerErrorCard } from '../src/ui/ServerErrorCard';

export default function PlaceholderScreen() {
  const api = useApi();
  const connection = useQuery({
    queryKey: ['placeholder', 'nearby'],
    queryFn: () => api.nearbyStations({ at: LOOP, mode: StationMode.Pickup, min: 1, limit: 1 }),
  });
  const age = useSnapshotAge();

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.topRow}>
        <GlassSurface radius={layout.searchBarHeight / 2} style={styles.searchBar}>
          <Icon name={IconName.Search} color={colors.textTertiary} />
          <AppText color={colors.textTertiary}>Where to?</AppText>
        </GlassSurface>
        <IconButton
          icon={IconName.Sliders}
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
        />
      </View>
      <View style={styles.center}>
        {connection.isError ? (
          <ServerErrorCard
            failure={toApiFailure({ thrown: connection.error })}
            onRetry={() => void connection.refetch()}
            retrying={connection.isFetching}
          />
        ) : (
          <View style={styles.title}>
            <AppText variant={TextVariant.SheetTitle}>ChiDock</AppText>
            <AppText variant={TextVariant.Secondary}>
              {connection.isSuccess
                ? `Connected · data updated ${formatAge(age?.ageSeconds ?? connection.data.snapshot.ageSeconds)}`
                : 'Connecting…'}
            </AppText>
          </View>
        )}
      </View>
      <Button label="Use my location" icon={IconName.Locate} onPress={() => undefined} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.mapBase,
    flex: 1,
    padding: layout.screenMargin,
  },
  topRow: {
    flexDirection: 'row',
    gap: layout.controlGap,
  },
  searchBar: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: layout.controlGap,
    height: layout.searchBarHeight,
    paddingHorizontal: 20,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    alignItems: 'center',
    gap: 6,
  },
});
