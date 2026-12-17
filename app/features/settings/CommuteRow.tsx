import { Pressable, StyleSheet, View } from 'react-native';
import { CommuteIcon, commuteIcon, commuteSubtitle } from '@/lib/storage/commuteRules';
import type { Commute } from '@/lib/storage/types';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';
import { ROW_PADDING } from './SettingsSection';

const ICON_SIZE = 30;
const ICON_GAP = 12;

/** Separator inset that lines up with the row text. */
export const COMMUTE_ROW_TEXT_INSET = ROW_PADDING + ICON_SIZE + ICON_GAP;

export const commuteIconStyles: Record<CommuteIcon, { icon: IconName; background: string }> = {
  [CommuteIcon.Home]: { icon: IconName.Home, background: colors.accent },
  [CommuteIcon.Work]: { icon: IconName.Work, background: colors.dropoff },
  [CommuteIcon.Place]: { icon: IconName.Pin, background: colors.fillControl },
};

export interface CommuteRowProps {
  commute: Commute;
  onPress: () => void;
}

export function CommuteRow({ commute, onPress }: CommuteRowProps) {
  const { icon, background } = commuteIconStyles[commuteIcon(commute.origin.label)];
  const subtitle = commuteSubtitle(commute);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={commute.name}
      accessibilityValue={{ text: subtitle }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: background }]}>
        <Icon name={icon} size={16} color={colors.white} />
      </View>
      <View style={styles.text}>
        <AppText variant={TextVariant.Headline} numberOfLines={1}>
          {commute.name}
        </AppText>
        <AppText variant={TextVariant.Secondary} numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      <Icon name={IconName.Chevron} size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

export function EmptyCommutesRow() {
  return (
    <View style={styles.row}>
      <AppText color={colors.textSecondary} style={styles.empty}>
        No saved commutes yet
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: ICON_GAP,
    minHeight: 60,
    paddingHorizontal: ROW_PADDING,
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
  empty: {
    fontSize: 17,
  },
  pressed: {
    opacity: 0.6,
  },
});
