import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/theme/colors';

export function MessageRow({ children }: { children: string }) {
  return (
    <View className="gap-[4px] px-[16px] py-[16px]">
      <AppText color={colors.textSecondary}>{children}</AppText>
    </View>
  );
}
