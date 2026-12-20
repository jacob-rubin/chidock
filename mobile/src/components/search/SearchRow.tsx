import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ROW_PADDING } from '@/components/ui/SettingsSection';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';

const ICON_SIZE = 36;
const ICON_GAP = 12;

/** Separator inset that lines up with the row text. */
export const PLACE_ROW_TEXT_INSET = ROW_PADDING + ICON_SIZE + ICON_GAP;

interface SearchRowProps {
  title: string;
  subtitle: string | null;
  trailing?: string | null;
  icon: IconName;
  iconBackgroundClass: string;
  onPress: () => void;
}

export function SearchRow({
  title,
  subtitle,
  trailing,
  icon,
  iconBackgroundClass,
  onPress,
}: SearchRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      className="min-h-[60px] flex-row items-center gap-[12px] px-[16px] py-[10px] active:opacity-60"
    >
      <View
        className={`h-[36px] w-[36px] items-center justify-center rounded-[18px] ${iconBackgroundClass}`}
      >
        <Icon name={icon} size={17} color={colors.white} strokeWidth={2.4} />
      </View>
      <View className="flex-1 gap-[2px]">
        <AppText variant={TextVariant.Headline} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant={TextVariant.Secondary} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ? <AppText variant={TextVariant.Secondary}>{trailing}</AppText> : null}
    </Pressable>
  );
}
