import { Pressable } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { GlassSurface } from './GlassSurface';
import { Icon, type IconName } from './Icon';

export interface IconButtonProps {
  icon: IconName;
  size?: 50 | 54;
  onPress: () => void;
  accessibilityLabel: string;
}

export function IconButton({ icon, size = 54, onPress, accessibilityLabel }: IconButtonProps) {
  return (
    <GlassSurface
      radius={size / 2}
      className={size === 54 ? 'h-[54px] w-[54px]' : 'h-[50px] w-[50px]'}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        className="flex-1 items-center justify-center active:opacity-70"
      >
        <Icon name={icon} color={colors.textPrimary} />
      </Pressable>
    </GlassSurface>
  );
}
