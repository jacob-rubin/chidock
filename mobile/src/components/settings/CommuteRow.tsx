import { Button, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  lineLimit,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { CommuteSymbol } from '@/components/commute/CommuteSymbol';
import { colors } from '@/theme/colors';
import { commuteIcon, commuteSubtitle } from '@/utils/commutes/commuteName';
import type { Commute } from '@/types/commuteTypes';

export interface CommuteRowProps {
  commute: Commute;
  onPress: () => void;
}

export function CommuteRow({ commute, onPress }: CommuteRowProps) {
  const subtitle = commuteSubtitle(commute);

  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle('plain'),
        accessibilityLabel(commute.name),
        accessibilityValue(subtitle),
      ]}
    >
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
        <CommuteSymbol icon={commuteIcon(commute.origin.label)} size={30} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1)]}>{commute.name}</Text>
          <Text
            modifiers={[
              font({ textStyle: 'subheadline' }),
              foregroundStyle(colors.textSecondary),
              lineLimit(1),
            ]}
          >
            {subtitle}
          </Text>
        </VStack>
        <Spacer />
        <Image systemName="chevron.right" size={14} color={colors.textTertiary} />
      </HStack>
    </Button>
  );
}

export function EmptyCommutesRow() {
  return <Text modifiers={[foregroundStyle(colors.textSecondary)]}>No saved commutes yet</Text>;
}
