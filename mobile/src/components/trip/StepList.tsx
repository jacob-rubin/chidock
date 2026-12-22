import { View } from 'react-native';
import { useDistanceUnit } from '@/stores/settingsStore';
import { StepRowState, type WindowRow } from '@/types/trip/tripTypes';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { formatDistance } from '@/utils/format';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';
import { stepIcons } from './stepIcons';

interface RowStyle {
  iconColor: string;
  textColor: string;
  textClass: string;
}

const rowStyles: Record<StepRowState, RowStyle> = {
  [StepRowState.Done]: {
    iconColor: colors.textTertiary,
    textColor: colors.textTertiary,
    textClass: 'line-through',
  },
  [StepRowState.Current]: {
    iconColor: colors.accentText,
    textColor: colors.textPrimary,
    textClass: 'font-semibold',
  },
  [StepRowState.Next]: {
    iconColor: colors.textSecondary,
    textColor: colors.textMuted,
    textClass: '',
  },
};

/** The previous, current, and next steps of the leg, finished ones struck through. */
export function StepList({ rows }: { rows: readonly WindowRow[] }) {
  const unit = useDistanceUnit();
  return (
    <View className="gap-[14px] px-[6px] py-[4px]">
      {rows.map((row) => {
        const style = rowStyles[row.state];
        const trailing =
          row.detail ??
          (row.distanceMeters !== null ? formatDistance(row.distanceMeters, unit) : null);
        return (
          <View key={`${row.pathIndex}-${row.text}`} className="flex-row items-center gap-[12px]">
            <Icon
              name={row.state === StepRowState.Done ? IconName.CheckCircle : stepIcons[row.icon]}
              size={20}
              color={style.iconColor}
            />
            <AppText
              color={style.textColor}
              className={`flex-1 ${style.textClass}`}
              numberOfLines={1}
            >
              {row.text}
            </AppText>
            {trailing ? <AppText variant={TextVariant.Secondary}>{trailing}</AppText> : null}
          </View>
        );
      })}
    </View>
  );
}
