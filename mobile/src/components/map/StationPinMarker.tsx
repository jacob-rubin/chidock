import { StationMode } from '@chidock/shared/mobile';
import { View } from 'react-native';
import { formatBikeSummary, formatCount } from '@/utils/format';
import { colors } from '@/theme/colors';
import { glass } from '@/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';
import { CountPill } from './CountPill';

export interface StationPinMarkerProps {
  mode: StationMode;
  count?: number;
  ebikes?: number;
}

const PIN_SIZE = 44;
const PILL_GAP = 8;
// Matching empty space on the opposite side keeps MapKit's anchor centered on the pin.
const PILL_SPACE = 200;

const modeStyles: Record<
  StationMode,
  {
    icon: IconName;
    pinClass: string;
    countColor: string;
    pillText: (count: number, ebikes: number) => string;
    pillOnLeft: boolean;
  }
> = {
  [StationMode.Pickup]: {
    icon: IconName.Bike,
    pinClass: 'bg-accent',
    countColor: colors.accentText,
    pillText: (count, ebikes) => formatBikeSummary(count, ebikes),
    pillOnLeft: false,
  },
  [StationMode.Dropoff]: {
    icon: IconName.Dock,
    pinClass: 'bg-dropoff',
    countColor: colors.dropoffText,
    pillText: (count) => formatCount(count, 'dock', 'docks'),
    pillOnLeft: true,
  },
};

export function StationPinMarker({ mode, count, ebikes = 0 }: StationPinMarkerProps) {
  const { icon, pinClass, countColor, pillText, pillOnLeft } = modeStyles[mode];

  // MapKit needs the full symmetric frame to center the pin when React Native flattens views.
  return (
    <View
      collapsable={false}
      className="items-center justify-center"
      style={{ height: PIN_SIZE, width: PIN_SIZE + 2 * (PILL_GAP + PILL_SPACE) }}
    >
      <View
        testID="station-pin"
        className={`h-[44px] w-[44px] items-center justify-center rounded-full border-[3px] border-white ${pinClass}`}
        style={glass.buttonShadow}
      >
        <Icon name={icon} size={22} color={colors.white} />
      </View>
      {count === undefined ? null : (
        <View
          className={`absolute top-[6px] w-[200px] ${pillOnLeft ? 'left-0 items-end' : 'right-0 items-start'}`}
        >
          <CountPill text={pillText(count, ebikes)} color={countColor} />
        </View>
      )}
    </View>
  );
}
