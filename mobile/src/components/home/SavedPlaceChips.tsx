import { Text } from '@expo/ui/swift-ui';
import { font, foregroundStyle, frame, lineLimit } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { SavedPlaceSymbol } from '@/components/savedPlaces/SavedPlaceSymbol';
import { GlassButton } from '@/components/ui/GlassButton';
import type { SavedDestination } from '@/types/savedPlaceTypes';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';

export interface SavedPlaceChipsProps {
  savedPlaces: readonly SavedDestination[];
  onOpen: (savedPlace: SavedDestination) => void;
}

export function SavedPlaceChips({ savedPlaces, onOpen }: SavedPlaceChipsProps) {
  if (savedPlaces.length === 0) {
    return null;
  }

  return (
    <View className="flex-row flex-wrap gap-[8px]" pointerEvents="box-none">
      {savedPlaces.map((savedPlace) => (
        <GlassButton
          key={savedPlace.id}
          height={layout.chipHeight}
          paddingLeading={8}
          paddingTrailing={14}
          accessibilityLabel={savedPlace.name}
          onPress={() => onOpen(savedPlace)}
        >
          <SavedPlaceSymbol size={24} />
          <Text
            modifiers={[
              font({ textStyle: 'subheadline', weight: 'semibold' }),
              foregroundStyle(colors.textPrimary),
              lineLimit(1),
              frame({ maxWidth: 220, alignment: 'leading' }),
            ]}
          >
            {savedPlace.name}
          </Text>
        </GlassButton>
      ))}
    </View>
  );
}
