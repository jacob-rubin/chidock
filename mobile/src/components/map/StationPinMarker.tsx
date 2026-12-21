import { StationMode } from '@chidock/shared/mobile';
import { View } from 'react-native';
import { formatCount } from '@/utils/format';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { glass } from '@/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';
import { CountPill } from './CountPill';

export interface StationPinMarkerProps {
  mode: StationMode;
  count?: number;
}

const PIN_SIZE = 44;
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

  // MapKit needs the full symmetric frame to center the pin when React Native flattens views.
  return (
    <View
      collapsable={false}
      className="items-center justify-center"
      style={{ height: PIN_SIZE, width: 2 * layout.stationPinHalfWidth }}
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
