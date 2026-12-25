import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { Button, HStack, Spacer, SwipeActions, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  background,
  contentShape,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { ROW_PADDING } from '@/components/ui/SettingsSection';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { useDistanceUnit } from '@/stores/settingsStore';
import { colors } from '@/theme/colors';
import type { PlaceDetails } from '@/types/placeDetails';
import { formatDistance } from '@/utils/format';

const secondaryText = [
  font({ textStyle: 'subheadline' }),
  foregroundStyle(colors.textSecondary),
  lineLimit(1),
];

const NUMBER_SIZE = 32;
const numberCircle = [
  font({ size: 15, weight: 'bold' }),
  foregroundStyle(colors.white),
  frame({ width: NUMBER_SIZE, height: NUMBER_SIZE }),
  background(colors.danger, shapes.circle()),
];

interface RecentPlaceRowProps {
  /** Matches the place's pin on the map. */
  number: number;
  place: PlaceDetails;
  from: LatLng | null;
  height: number;
  isLast: boolean;
  onChoose: (place: PlaceDetails) => void;
}

export function RecentPlaceRow({
  number,
  place,
  from,
  height,
  isLast,
  onChoose,
}: RecentPlaceRowProps) {
  const unit = useDistanceUnit();
  const distance = from ? formatDistance(haversineMeters(from, place), unit) : null;
  const details = [place.detail, distance].filter((part) => part !== null).join(' · ');

  return (
    <SwipeActions>
      {/* Keep the default button style. With 'plain', sliding a second row taps it. */}
      <Button
        onPress={() => onChoose(place)}
        modifiers={[
          accessibilityLabel(place.label),
          accessibilityValue(details),
          listRowBackground('transparent'),
          listRowInsets({ top: 0, leading: ROW_PADDING, bottom: 0, trailing: ROW_PADDING }),
          listRowSeparator(isLast ? 'hidden' : 'automatic', 'bottom'),
        ]}
      >
        <HStack spacing={12} modifiers={[frame({ height }), contentShape(shapes.rectangle())]}>
          <Text modifiers={numberCircle}>{String(number)}</Text>
          <VStack alignment="leading" spacing={2}>
            <Text
              modifiers={[
                font({ textStyle: 'headline' }),
                foregroundStyle(colors.textPrimary),
                lineLimit(1),
              ]}
            >
              {place.label}
            </Text>
            {place.detail ? <Text modifiers={secondaryText}>{place.detail}</Text> : null}
          </VStack>
          <Spacer />
          {distance ? (
            <Text modifiers={[...secondaryText, layoutPriority(1)]}>{distance}</Text>
          ) : null}
        </HStack>
      </Button>
      <SwipeActions.Actions>
        <Button
          role="destructive"
          label="Delete"
          onPress={() => useRecentPlacesStore.getState().deleteRecentPlace(place.id ?? '')}
        />
      </SwipeActions.Actions>
    </SwipeActions>
  );
}
