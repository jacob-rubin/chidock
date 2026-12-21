import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { glass } from '@/theme/glass';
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
    <View
      testID="commute-origin-marker"
      className="h-[32px] w-[32px] items-center justify-center rounded-full border-[3px] border-white bg-accent"
      style={glass.buttonShadow}
    >
      <Icon name={icon} size={15} color={colors.white} strokeWidth={2.6} />
    </View>
  );
  if (!label) {
    return circle;
  }
  return (
    <View
      collapsable={false}
      className="items-center justify-center"
      style={{
        height: Math.max(SIZE, COUNT_PILL_HEIGHT),
        width: SIZE + 2 * (PILL_GAP + PILL_SPACE),
      }}
    >
      {circle}
      <View className="absolute right-0 w-[190px] items-start">
        <CountPill text={label} color={colors.accentText} />
      </View>
    </View>
  );
}
