import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';
import { COUNT_PILL_HEIGHT, CountPill } from './CountPill';

export interface CommuteOriginMarkerProps {
  icon?: IconName;
  label?: string;
}

const SIZE = 32;
const PILL_GAP = 8;
// Matching empty space on the left keeps the circle centered on the commute's start.
const PILL_SPACE = 190;

/** Where a saved commute starts when the rider is somewhere else. */
export function CommuteOriginMarker({ icon = IconName.Home, label }: CommuteOriginMarkerProps) {
  const circle = (
    <View testID="commute-origin-marker" style={[styles.circle, glass.buttonShadow]}>
      <Icon name={icon} size={15} color={colors.white} strokeWidth={2.6} />
    </View>
  );
  if (!label) {
    return circle;
  }
  return (
    <View style={styles.frame}>
      {circle}
      <View style={styles.pillSlot}>
        <CountPill text={label} color={colors.accentText} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderColor: colors.white,
    borderRadius: SIZE / 2,
    borderWidth: 3,
    height: SIZE,
    justifyContent: 'center',
    width: SIZE,
  },
  frame: {
    alignItems: 'center',
    height: Math.max(SIZE, COUNT_PILL_HEIGHT),
    justifyContent: 'center',
    width: SIZE + 2 * (PILL_GAP + PILL_SPACE),
  },
  pillSlot: {
    alignItems: 'flex-start',
    position: 'absolute',
    right: 0,
    width: PILL_SPACE,
  },
});
