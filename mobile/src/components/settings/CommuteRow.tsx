import { Button, HStack, Image, Spacer, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  lineLimit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { CommuteSymbol } from '@/components/commute/CommuteSymbol';
import { colors } from '@/theme/colors';
import type { Commute } from '@/types/commuteTypes';

export interface CommuteRowProps {
  commute: Commute;
  onPress: () => void;
}

export function CommuteRow({ commute, onPress }: CommuteRowProps) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain'), accessibilityLabel(commute.name)]}>
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
        <CommuteSymbol size={30} />
        <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1)]}>{commute.name}</Text>
        <Spacer />
        <Image systemName="chevron.right" size={14} color={colors.textTertiary} />
      </HStack>
    </Button>
  );
}

export function EmptyCommutesRow() {
  return <Text modifiers={[foregroundStyle(colors.textSecondary)]}>No saved commutes yet</Text>;
}
