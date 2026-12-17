import { StationMode } from '@chidock/shared/mobile';
import { View } from 'react-native';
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
  { icon: IconName; countColor: string; unit: [string, string]; pillOnLeft: boolean }
> = {
  [StationMode.Pickup]: {
    icon: IconName.Bike,
    countColor: colors.accentText,
    unit: ['bike', 'bikes'],
    pillOnLeft: false,
  },
  [StationMode.Dropoff]: {
    icon: IconName.Dock,
    countColor: colors.dropoffText,
    unit: ['dock', 'docks'],
    pillOnLeft: true,
  },
};

export function StationPinMarker({ mode, count }: StationPinMarkerProps) {
  const { icon, countColor, unit, pillOnLeft } = modeStyles[mode];

  return (
    <View
      className="items-center justify-center"
      style={{ height: PIN_SIZE, width: PIN_SIZE + 2 * (PILL_GAP + PILL_SPACE) }}
    >
      <View
        testID="station-pin"
        className={`h-[44px] w-[44px] items-center justify-center rounded-full border-[3px] border-white ${
          mode === StationMode.Pickup ? 'bg-accent' : 'bg-dropoff'
        }`}
        style={glass.buttonShadow}
      >
        <Icon name={icon} size={22} color={colors.white} />
      </View>
      {count === undefined ? null : (
        <View
          className={`absolute top-[6px] w-[104px] ${pillOnLeft ? 'left-0 items-end' : 'right-0 items-start'}`}
        >
          <CountPill text={formatCount(count, ...unit)} color={countColor} />
        </View>
      )}
    </View>
  );
}
