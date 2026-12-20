import { Pressable } from 'react-native';
import { colors } from '@/theme/colors';
import { Icon, IconName } from '@/components/ui/Icon';

export function EndTripButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="End trip"
      onPress={onPress}
      hitSlop={8}
      className="h-[32px] w-[32px] items-center justify-center rounded-full bg-fillControl active:opacity-70"
    >
      <Icon name={IconName.Close} size={16} color={colors.textSecondary} />
    </Pressable>
  );
}
