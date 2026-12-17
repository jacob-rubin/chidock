import { Pressable, View } from 'react-native';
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

const rowClassName = 'min-h-[60px] flex-row items-center gap-[12px] px-[16px] py-[10px]';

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
      className={`${rowClassName} active:opacity-60`}
    >
      <View
        className="h-[30px] w-[30px] items-center justify-center rounded-[15px]"
        style={{ backgroundColor: background }}
      >
        <Icon name={icon} size={16} color={colors.white} />
      </View>
      <View className="flex-1 gap-[2px]">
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
    <View className={rowClassName}>
      <AppText color={colors.textSecondary} className="!text-[17px]">
        No saved commutes yet
      </AppText>
    </View>
  );
}
