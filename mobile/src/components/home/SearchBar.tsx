import { Image, Text } from '@expo/ui/swift-ui';
import { font, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { GlassButton } from '@/components/ui/GlassButton';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';

export interface SearchBarProps {
  onPress: () => void;
}

export function SearchBar({ onPress }: SearchBarProps) {
  return (
    <GlassButton
      height={layout.searchBarHeight}
      width="fill"
      paddingLeading={20}
      paddingTrailing={20}
      spacing={10}
      accessibilityLabel="Where to?"
      onPress={onPress}
    >
      <Image systemName="magnifyingglass" size={20} color={colors.textSecondary} />
      <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(colors.textSecondary)]}>
        Where to?
      </Text>
    </GlassButton>
  );
}
