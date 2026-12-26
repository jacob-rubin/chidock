import { StationMode } from '@chidock/shared/mobile';
import { View } from 'react-native';
import { formatCount } from '@/utils/format';
import { colors } from '@/theme/colors';
import { glass } from '@/theme/glass';
import { layout } from '@/theme/layout';
import { Icon, IconName, type IconProps } from '@/components/ui/Icon';
import { MarkerTone, PillSide, type BikePill, type DockPill } from '@/types/mapTypes';
import { CountPill } from './CountPill';
import { StationCountMarker } from './StationCountMarker';

export type StationPinMarkerProps =
  { mode: StationMode.Pickup; pill?: BikePill } | { mode: StationMode.Dropoff; pill?: DockPill };

const PIN_SIZE = 44;

const modeStyles: Record<StationMode, { icon: IconProps['name']; pinClass: string }> = {
  [StationMode.Pickup]: { icon: IconName.Bike, pinClass: 'bg-accent' },
  [StationMode.Dropoff]: { icon: IconName.Dock, pinClass: 'bg-dropoff' },
};

const sideClasses: Record<PillSide, string> = {
  [PillSide.Left]: 'left-0 items-end',
  [PillSide.Right]: 'right-0 items-start',
};

export function StationPinMarker({ mode, pill }: StationPinMarkerProps) {
  const { icon, pinClass } = modeStyles[mode];

  // MapKit needs the full symmetric frame to center the pin when React Native flattens views.
  return (
    <View
      collapsable={false}
      className="items-center justify-center"
      style={{ height: PIN_SIZE, width: 2 * layout.stationPinHalfWidth }}
    >
      <View
        testID="station-pin"
        className={`h-[44px] w-[44px] items-center justify-center rounded-full border-[3px] border-white ${pinClass}`}
        style={glass.buttonShadow}
      >
        <Icon name={icon} size={22} color={colors.white} />
      </View>
      {pill ? (
        <View
          testID="station-pin-pill"
          className={`absolute top-[6px] ${sideClasses[pill.side]}`}
          style={{ width: layout.stationPillWidth }}
        >
          {mode === StationMode.Pickup ? (
            <StationCountMarker count={pill.count} ebikes={pill.ebikes} tone={MarkerTone.Normal} />
          ) : (
            <CountPill text={formatCount(pill.count, 'dock', 'docks')} color={colors.dropoffText} />
          )}
        </View>
      ) : null}
    </View>
  );
}
