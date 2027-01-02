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
import { SavedPlaceSymbol } from '@/components/savedPlaces/SavedPlaceSymbol';
import { colors } from '@/theme/colors';
import { savedPlaceSubtitle } from '@/utils/savedPlaces/savedPlaceName';
import type { SavedDestination } from '@/types/savedPlaceTypes';

export interface SavedPlaceRowProps {
  savedPlace: SavedDestination;
  onPress: () => void;
}

export function SavedPlaceRow({ savedPlace, onPress }: SavedPlaceRowProps) {
  const subtitle = savedPlaceSubtitle(savedPlace);

  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle('plain'),
        accessibilityLabel(savedPlace.name),
        accessibilityValue(subtitle),
      ]}
    >
      <HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
        <SavedPlaceSymbol size={30} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1)]}>{savedPlace.name}</Text>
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

export function EmptySavedPlacesRow() {
  return (
    <Text modifiers={[foregroundStyle(colors.textSecondary)]}>
      No saved places yet. Star a destination on Results or Route to save it here.
    </Text>
  );
}
