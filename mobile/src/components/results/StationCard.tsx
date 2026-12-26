import { View } from 'react-native';
import { StationMode } from '@/services/api/types';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Icon, IconName, type IconProps } from '@/components/ui/Icon';

const modeStyles: Record<
  StationMode,
  { icon: IconProps['name']; iconClass: string; textClass: string; text: string }
> = {
  [StationMode.Pickup]: {
    icon: IconName.Bike,
    iconClass: 'bg-accent',
    textClass: '!text-accentText',
    text: colors.accentText,
  },
  [StationMode.Dropoff]: {
    icon: IconName.Dock,
    iconClass: 'bg-dropoff',
    textClass: '!text-dropoffText',
    text: colors.dropoffText,
  },
};

export interface StationCardProps {
  mode: StationMode;
  overline: string;
  name: string;
  walkLine: string | null;
  detail: string | null;
  count: number;
  unit: string;
  /** Defaults to the mode's color; warning and stale counts override it. */
  countColor?: string;
  showIcon: boolean;
}

export function StationCard({
  mode,
  overline,
  name,
  walkLine,
  detail,
  count,
  unit,
  countColor,
  showIcon,
}: StationCardProps) {
  const { icon, iconClass, textClass, text } = modeStyles[mode];

  return (
    <Card className="flex-row items-center gap-[12px]">
      {showIcon ? (
        <View
          className={`h-[42px] w-[42px] items-center justify-center rounded-[21px] ${iconClass}`}
        >
          <Icon name={icon} size={22} color={colors.white} />
        </View>
      ) : null}
      <View className="flex-1 gap-[1px]">
        <AppText variant={TextVariant.Overline} className={textClass}>
          {overline}
        </AppText>
        <AppText variant={TextVariant.Headline} className="!text-[18px]">
          {name}
        </AppText>
        {walkLine ? <AppText variant={TextVariant.Secondary}>{walkLine}</AppText> : null}
        {detail ? (
          <AppText variant={TextVariant.Caption} className="mt-[3px]">
            {detail}
          </AppText>
        ) : null}
      </View>
      <View className="items-end gap-[4px]">
        <AppText variant={TextVariant.Count} color={countColor ?? text}>
          {count}
        </AppText>
        <AppText variant={TextVariant.Caption}>{unit}</AppText>
      </View>
    </Card>
  );
}
