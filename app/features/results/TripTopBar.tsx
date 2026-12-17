import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { useCommute } from '@/lib/storage/commutesStore';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';

export interface TripTopBarProps {
  request: JourneyRequest;
  onBack: () => void;
}

/** "My location → Work", or "Home → Work · saved commute" for a commute. */
export function TripTopBar({ request, onBack }: TripTopBarProps) {
  const insets = useSafeAreaInsets();
  const commute = useCommute(request.commuteId ?? '');
  const commuteName = request.origin.kind === OriginKind.Commute ? commute?.name : undefined;

  return (
    <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
      <IconButton icon={IconName.Back} size={50} accessibilityLabel="Back" onPress={onBack} />
      <GlassSurface radius={layout.topBarHeight / 2} style={styles.bar}>
        <View style={styles.labels}>
          {commuteName ? (
            <>
              <AppText numberOfLines={1} style={styles.strong}>
                {commuteName}
              </AppText>
              <AppText color={colors.textSecondary} numberOfLines={1} style={styles.shrink}>
                · saved commute
              </AppText>
            </>
          ) : (
            <>
              <AppText color={colors.textSecondary} numberOfLines={1} style={styles.shrink}>
                {request.origin.label}
              </AppText>
              <Icon name={IconName.ArrowRight} size={14} color={colors.textSecondary} />
              <AppText numberOfLines={1} style={styles.strong}>
                {request.destination.label}
              </AppText>
            </>
          )}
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
  shrink: {
    flexShrink: 1,
  },
  strong: {
    flexShrink: 1,
    fontWeight: '600',
  },
});
