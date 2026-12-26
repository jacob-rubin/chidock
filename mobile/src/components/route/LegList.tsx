import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LegKind } from '@/services/api/types';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Icon, IconName, type IconProps } from '@/components/ui/Icon';
import type { LegRow } from '@/utils/route/legRows';

const kindStyles: Record<LegKind, { icon: IconProps['name']; backgroundClass: string }> = {
  [LegKind.Walk]: { icon: IconName.Walk, backgroundClass: 'bg-fillControl' },
  [LegKind.Ride]: { icon: IconName.Bike, backgroundClass: 'bg-accent' },
};

export interface LegListProps {
  rows: readonly LegRow[];
  /** Set when each row should open its leg elsewhere (Apple Maps without location). */
  onOpen?: (row: LegRow) => void;
}

function RowContent({ row }: { row: LegRow }) {
  const { icon, backgroundClass } = kindStyles[row.kind];
  return (
    <>
      <View
        className={`h-[34px] w-[34px] items-center justify-center rounded-[17px] ${backgroundClass}`}
      >
        <Icon name={icon} size={18} color={colors.white} />
      </View>
      <View className="flex-1 gap-[2px]">
        <AppText className="font-semibold">{row.title}</AppText>
        <AppText variant={TextVariant.Secondary}>{row.subtitle}</AppText>
      </View>
      <AppText
        variant={TextVariant.Secondary}
        className="!text-textPrimary"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {row.startsAt}
      </AppText>
    </>
  );
}

export function LegList({ rows, onOpen }: LegListProps) {
  return (
    <Card className="!py-[4px]">
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <View className="ml-[46px] bg-separator" style={{ height: StyleSheet.hairlineWidth }} />
          ) : null}
          {onOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={row.title}
              accessibilityHint="Opens this leg in Apple Maps"
              onPress={() => onOpen(row)}
              className="flex-row items-center gap-[12px] py-[10px] active:opacity-70"
            >
              <RowContent row={row} />
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-[12px] py-[10px]">
              <RowContent row={row} />
            </View>
          )}
        </Fragment>
      ))}
    </Card>
  );
}
