import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName, type IconProps } from '@/components/ui/Icon';
import { MarkerTone } from '@/types/mapTypes';
import { BikeKind, bikeCountItems, formatBikeSummary } from '@/utils/format';

export interface StationCountMarkerProps {
  count: number;
  ebikes: number;
  tone: MarkerTone;
}

const HEIGHT = 32;

const pillClass = 'h-[32px] flex-row items-center gap-[6px] px-[10px]';

const bikeIcons: Record<BikeKind, IconProps['name']> = {
  [BikeKind.Classic]: IconName.Bike,
  [BikeKind.Electric]: IconName.Bolt,
};

const toneStyles: Record<MarkerTone, { foreground: string; surfaceClass: string | null }> = {
  [MarkerTone.Normal]: { foreground: colors.accentText, surfaceClass: null },
  [MarkerTone.Muted]: { foreground: colors.textTertiary, surfaceClass: null },
  [MarkerTone.Low]: {
    foreground: colors.white,
    surfaceClass: 'rounded-full border border-[rgba(255,255,255,0.13)] bg-warningMarker',
  },
  [MarkerTone.Empty]: {
    foreground: colors.textTertiary,
    surfaceClass: 'rounded-full border-[1.5px] border-dashed border-[rgba(142,142,147,0.7)]',
  },
};

export function StationCountMarker({ count, ebikes, tone }: StationCountMarkerProps) {
  const { foreground, surfaceClass } = toneStyles[tone];
  const pillProps = {
    testID: 'station-count-marker',
    accessible: true,
    accessibilityLabel: formatBikeSummary(count, ebikes),
  };
  const content = bikeCountItems(count, ebikes).map((item) => (
    <View key={item.kind} className="flex-row items-center gap-[4px]">
      <Icon name={bikeIcons[item.kind]} size={16} color={foreground} />
      <AppText
        color={foreground}
        className="text-[15px] font-bold"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {item.count}
      </AppText>
    </View>
  ));

  if (surfaceClass) {
    return (
      <View {...pillProps} className={`${pillClass} ${surfaceClass}`}>
        {content}
      </View>
    );
  }
  return (
    <GlassSurface radius={HEIGHT / 2}>
      <View {...pillProps} className={pillClass}>
        {content}
      </View>
    </GlassSurface>
  );
}
