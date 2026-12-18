import { Pressable, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';

export interface SettingsHeaderProps {
  onDone: () => void;
}

export function SettingsHeader({ onDone }: SettingsHeaderProps) {
  return (
    <View className="flex-row items-center justify-between">
      <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
        Settings
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done"
        onPress={onDone}
        className="h-[36px] justify-center rounded-[18px] bg-accent px-[18px] active:opacity-80"
      >
        <AppText color={colors.white} className="font-semibold">
          Done
        </AppText>
      </Pressable>
    </View>
  );
}
