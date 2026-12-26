import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, type IconProps } from '@/components/ui/Icon';

export enum TripBannerTone {
  Maneuver = 'maneuver',
  Dock = 'dock',
}

const tileClass: Record<TripBannerTone, string> = {
  [TripBannerTone.Maneuver]: 'bg-accent',
  [TripBannerTone.Dock]: 'bg-dropoff',
};

export interface TripBannerProps {
  tone: TripBannerTone;
  icon: IconProps['name'];
  title: string;
  subtitle: string;
}

/** The top banner in trip mode: the next turn ("60 m · Turn right…") or "Dock your bike". */
export function TripBanner({ tone, icon, title, subtitle }: TripBannerProps) {
  return (
    <GlassSurface radius={layout.cardRadius} className="px-[14px] py-[12px]">
      <View className="flex-row items-center gap-[14px]" accessibilityRole="summary">
        <View
          className={`h-[50px] w-[50px] items-center justify-center rounded-[14px] ${tileClass[tone]}`}
        >
          <Icon name={icon} size={28} color={colors.white} />
        </View>
        <View className="flex-1">
          <AppText variant={TextVariant.Maneuver} numberOfLines={1}>
            {title}
          </AppText>
          <AppText className="font-semibold" numberOfLines={2}>
            {subtitle}
          </AppText>
        </View>
      </View>
    </GlassSurface>
  );
}
