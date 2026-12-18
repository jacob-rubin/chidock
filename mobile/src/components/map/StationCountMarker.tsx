import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { MarkerTone } from '@/types/mapTypes';

export interface StationCountMarkerProps {
  count: number;
  tone: MarkerTone;
}

const HEIGHT = 32;

const toneStyles: Record<MarkerTone, { foreground: string; filled: boolean }> = {
  [MarkerTone.Normal]: { foreground: colors.accentText, filled: false },
  [MarkerTone.Muted]: { foreground: colors.textTertiary, filled: false },
  [MarkerTone.Low]: { foreground: colors.white, filled: true },
};

export function StationCountMarker({ count, tone }: StationCountMarkerProps) {
  const { foreground, filled } = toneStyles[tone];
  const content = (
    <>
      <Icon name={IconName.Bike} size={16} color={foreground} />
      <AppText
        color={foreground}
        className="text-[15px] font-bold"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {count}
      </AppText>
    </>
  );

  const pillClass = 'h-[32px] flex-row items-center gap-[5px] px-[10px]';

  if (filled) {
    return (
      <View
        testID="station-count-marker"
        className={`${pillClass} rounded-full border border-[rgba(255,255,255,0.13)] bg-warningMarker`}
      >
        {content}
      </View>
    );
  }
  return (
    <GlassSurface radius={HEIGHT / 2}>
      <View testID="station-count-marker" className={pillClass}>
        {content}
      </View>
    </GlassSurface>
  );
}
