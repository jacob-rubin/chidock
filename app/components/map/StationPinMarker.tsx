import { StationMode } from '@chidock/shared/mobile';
import { StyleSheet, View } from 'react-native';
import { formatCount } from '@/lib/format';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';
import { CountPill } from './CountPill';

export interface StationPinMarkerProps {
  mode: StationMode;
  count?: number;
}

const PIN_SIZE = 44;
const PILL_GAP = 8;
// Room for the pill on one side; the same space on the other keeps the pin centered on the station.
const PILL_SPACE = 104;

const modeStyles: Record<
  StationMode,
  { icon: IconName; fill: string; countColor: string; unit: [string, string]; pillOnLeft: boolean }
> = {
  [StationMode.Pickup]: {
    icon: IconName.Bike,
    fill: colors.accent,
    countColor: colors.accentText,
    unit: ['bike', 'bikes'],
    pillOnLeft: false,
  },
  [StationMode.Dropoff]: {
    icon: IconName.Dock,
    fill: colors.dropoff,
    countColor: colors.dropoffText,
    unit: ['dock', 'docks'],
    pillOnLeft: true,
  },
};

export function StationPinMarker({ mode, count }: StationPinMarkerProps) {
  const { icon, fill, countColor, unit, pillOnLeft } = modeStyles[mode];

  return (
    <View style={styles.frame}>
      <View
        testID="station-pin"
        className={`h-11 w-11 items-center justify-center rounded-full border-[3px] border-white ${
          mode === StationMode.Pickup ? 'bg-accent' : 'bg-dropoff'
        }`}
        style={glass.buttonShadow}
      >
        <Icon name={icon} size={22} color={colors.white} />
      </View>
      {count === undefined ? null : (
        <View style={[styles.pillSlot, pillOnLeft ? styles.left : styles.right]}>
          <CountPill text={formatCount(count, ...unit)} color={countColor} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    height: PIN_SIZE,
    justifyContent: 'center',
    width: PIN_SIZE + 2 * (PILL_GAP + PILL_SPACE),
  },
  pin: {
    alignItems: 'center',
    borderColor: colors.white,
    borderRadius: PIN_SIZE / 2,
    borderWidth: 3,
    height: PIN_SIZE,
    justifyContent: 'center',
    width: PIN_SIZE,
  },
  pillSlot: {
    position: 'absolute',
    top: (PIN_SIZE - 32) / 2,
    width: PILL_SPACE,
  },
  left: {
    alignItems: 'flex-end',
    left: 0,
  },
  right: {
    alignItems: 'flex-start',
    right: 0,
  },
});
