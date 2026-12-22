import { Image } from '@expo/ui/swift-ui';
import { font } from '@expo/ui/swift-ui/modifiers';
import { GlassButton } from '@/components/ui/GlassButton';
import { colors } from '@/theme/colors';

const SIZE = 54;

export interface StarButtonProps {
  saved: boolean;
  onPress: () => void;
}

/** Saves the trip as a commute; filled and inert once it is one. */
export function StarButton({ saved, onPress }: StarButtonProps) {
  return (
    <GlassButton
      height={SIZE}
      width={SIZE}
      accessibilityLabel={saved ? 'Saved commute' : 'Save as commute'}
      disabled={saved}
      selected={saved}
      onPress={onPress}
    >
      <Image
        systemName={saved ? 'star.fill' : 'star'}
        color={saved ? colors.accentText : colors.textPrimary}
        modifiers={[font({ size: 20, weight: 'semibold' })]}
      />
    </GlassButton>
  );
}
