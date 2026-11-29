import { Redirect, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useJourney } from '../../src/journey/journey';
import { colors } from '../../src/theme/colors';
import { layout } from '../../src/theme/layout';
import { AppText } from '../../src/ui/AppText';
import { GlassSurface } from '../../src/ui/GlassSurface';
import { Icon, IconName } from '../../src/ui/Icon';
import { IconButton } from '../../src/ui/IconButton';

// Placeholder until FE-05 builds the results screen.
export default function ResultsScreen() {
  const insets = useSafeAreaInsets();
  const request = useJourney((state) => state.request);

  if (!request) {
    return <Redirect href="/" />;
  }

  return (
    <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
      <IconButton
        icon={IconName.Back}
        size={50}
        accessibilityLabel="Back"
        onPress={() => router.back()}
      />
      <GlassSurface radius={layout.topBarHeight / 2} style={styles.bar}>
        <View style={styles.labels}>
          <AppText color={colors.textSecondary} numberOfLines={1} style={styles.origin}>
            {request.origin.label}
          </AppText>
          <Icon name={IconName.ArrowRight} size={14} color={colors.textSecondary} />
          <AppText numberOfLines={1} style={styles.destination}>
            {request.destination.label}
          </AppText>
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    gap: layout.controlGap,
    paddingHorizontal: layout.screenMargin,
  },
  bar: {
    flex: 1,
    height: layout.topBarHeight,
    justifyContent: 'center',
  },
  labels: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
  },
  origin: {
    flexShrink: 1,
  },
  destination: {
    flexShrink: 1,
    fontWeight: '600',
  },
});
