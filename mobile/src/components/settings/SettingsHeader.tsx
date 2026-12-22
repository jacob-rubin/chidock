import { View } from 'react-native';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonSize } from '@/components/ui/Button';

export interface SettingsHeaderProps {
  onDone: () => void;
}

export function SettingsHeader({ onDone }: SettingsHeaderProps) {
  return (
    <View className="flex-row items-center justify-between px-[20px] pt-[28px]">
      <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
        Settings
      </AppText>
      <Button size={ButtonSize.Compact} label="Done" onPress={onDone} />
    </View>
  );
}
