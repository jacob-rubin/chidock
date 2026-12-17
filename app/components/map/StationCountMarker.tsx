import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { MarkerTone } from './scene';

export interface StationCountMarkerProps {
  count: number;
  tone: MarkerTone;
}

const HEIGHT = 32;

const toneStyles: Record<MarkerTone, { foreground: string; fill: string | null }> = {
  [MarkerTone.Normal]: { foreground: colors.accentText, fill: null },
  [MarkerTone.Muted]: { foreground: colors.textTertiary, fill: null },
  [MarkerTone.Low]: { foreground: colors.white, fill: colors.warningMarker },
};

export function StationCountMarker({ count, tone }: StationCountMarkerProps) {
  const { foreground, fill } = toneStyles[tone];
  const content = (
    <>
      <Icon name={IconName.Bike} size={16} color={foreground} />
      <AppText color={foreground} style={styles.count}>
        {count}
      </AppText>
    </>
  );

  if (fill) {
    return (
      <View
        testID="station-count-marker"
        style={[styles.pill, styles.filled, { backgroundColor: fill }]}
      >
        {content}
      </View>
    );
  }
  return (
    <GlassSurface radius={HEIGHT / 2}>
      <View testID="station-count-marker" style={styles.pill}>
        {content}
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    height: HEIGHT,
    paddingHorizontal: 10,
  },
  filled: {
    borderColor: 'rgba(255,255,255,0.13)',
    borderRadius: HEIGHT / 2,
    borderWidth: 1,
  },
  count: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
