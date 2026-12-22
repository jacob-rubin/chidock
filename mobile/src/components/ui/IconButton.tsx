import { Image } from '@expo/ui/swift-ui';
import { font } from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/theme/colors';
import { GlassButton } from './GlassButton';
import type { IconName } from './Icon';
import { symbols } from './symbols';

export interface IconButtonProps {
  icon: IconName;
  size?: 50 | 54;
  onPress: () => void;
  accessibilityLabel: string;
}

export function IconButton({ icon, size = 54, onPress, accessibilityLabel }: IconButtonProps) {
  return (
    <GlassButton
      height={size}
      width={size}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
    >
      <Image
        systemName={symbols[icon]}
        color={colors.textPrimary}
        modifiers={[font({ size: 20, weight: 'semibold' })]}
      />
    </GlassButton>
  );
}
