import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LegKind } from '@/lib/api/types';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icon';
import type { LegRow } from './legs';

const ICON_SIZE = 34;
const ICON_GAP = 12;

const kindStyles: Record<LegKind, { icon: IconName; background: string }> = {
  [LegKind.Walk]: { icon: IconName.Walk, background: colors.fillControl },
  [LegKind.Ride]: { icon: IconName.Bike, background: colors.accent },
};

export interface LegListProps {
  rows: readonly LegRow[];
  /** Set when each row should open its leg elsewhere (Apple Maps without location). */
  onOpen?: (row: LegRow) => void;
}

function RowContent({ row }: { row: LegRow }) {
  const { icon, background } = kindStyles[row.kind];
  return (
    <>
      <View style={[styles.icon, { backgroundColor: background }]}>
        <Icon name={icon} size={18} color={colors.white} />
      </View>
      <View style={styles.text}>
        <AppText style={styles.title}>{row.title}</AppText>
        <AppText variant={TextVariant.Secondary}>{row.subtitle}</AppText>
      </View>
      <AppText variant={TextVariant.Secondary} style={styles.clock}>
        {row.startsAt}
      </AppText>
    </>
  );
}

export function LegList({ rows, onOpen }: LegListProps) {
  return (
    <Card style={styles.card}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={styles.separator} /> : null}
          {onOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={row.title}
              accessibilityHint="Opens this leg in Apple Maps"
              onPress={() => onOpen(row)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <RowContent row={row} />
            </Pressable>
          ) : (
            <View style={styles.row}>
              <RowContent row={row} />
            </View>
          )}
        </Fragment>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 4,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: ICON_GAP,
    paddingVertical: 10,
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
    gap: 2,
  },
  title: {
    fontWeight: '600',
  },
  clock: {
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  separator: {
    backgroundColor: colors.separator,
    height: StyleSheet.hairlineWidth,
    marginLeft: ICON_SIZE + ICON_GAP,
  },
  pressed: {
    opacity: 0.7,
  },
});
