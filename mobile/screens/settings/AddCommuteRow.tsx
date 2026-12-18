import { Pressable, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';

export interface AddCommuteRowProps {
  disabled: boolean;
  onPress: () => void;
}

export function AddCommuteRow({ disabled, onPress }: AddCommuteRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add commute"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[54px] flex-row items-center gap-[12px] px-[16px] ${disabled ? 'opacity-40' : 'active:opacity-60'}`}
    >
      <View className="w-[30px] items-center">
        <Icon name={IconName.Plus} size={22} color={colors.accentText} />
      </View>
      <AppText color={colors.accentText} className="!text-[17px] font-semibold">
        Add commute
      </AppText>
    </Pressable>
  );
}
