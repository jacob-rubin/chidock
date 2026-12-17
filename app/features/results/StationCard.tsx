import { StyleSheet, View } from 'react-native';
import { StationMode } from '@/lib/api/types';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icon';

const ICON_SIZE = 42;

const modeStyles: Record<StationMode, { icon: IconName; fill: string; text: string }> = {
  [StationMode.Pickup]: { icon: IconName.Bike, fill: colors.accent, text: colors.accentText },
  [StationMode.Dropoff]: { icon: IconName.Dock, fill: colors.dropoff, text: colors.dropoffText },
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
  const { icon, fill, text } = modeStyles[mode];

  return (
    <Card style={styles.card}>
      {showIcon ? (
        <View style={[styles.icon, { backgroundColor: fill }]}>
          <Icon name={icon} size={22} color={colors.white} />
        </View>
      ) : null}
      <View style={styles.text}>
        <AppText variant={TextVariant.Overline} color={text}>
          {overline}
        </AppText>
        <AppText variant={TextVariant.Headline} style={styles.name}>
          {name}
        </AppText>
        {walkLine ? <AppText variant={TextVariant.Secondary}>{walkLine}</AppText> : null}
        {detail ? (
          <AppText variant={TextVariant.Caption} style={styles.detail}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <View style={styles.count}>
        <AppText variant={TextVariant.Count} color={countColor ?? text}>
          {count}
        </AppText>
        <AppText variant={TextVariant.Caption}>{unit}</AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  icon: {
    alignItems: 'center',
    borderRadius: ICON_SIZE / 2,
    height: ICON_SIZE,
    justifyContent: 'center',
    width: ICON_SIZE,
  },
  text: {
    flex: 1,
    gap: 1,
  },
  name: {
    fontSize: 18,
  },
  detail: {
    marginTop: 3,
  },
  count: {
    alignItems: 'flex-end',
    gap: 4,
  },
});
