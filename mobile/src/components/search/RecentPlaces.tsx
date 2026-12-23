import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import { Button, HStack, List, Spacer, SwipeActions, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  contentShape,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  scrollContentBackground,
  scrollDisabled,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useWindowDimensions } from 'react-native';
import { IconName } from '@/components/ui/Icon';
import { RoundSymbol } from '@/components/ui/RoundSymbol';
import { ROW_PADDING, SettingsSection } from '@/components/ui/SettingsSection';
import { SwiftUIHost } from '@/components/ui/SwiftUIHost';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { useDistanceUnit } from '@/stores/settingsStore';
import { colors } from '@/theme/colors';
import type { SavedPlace } from '@/types/commuteTypes';
import { formatDistance } from '@/utils/format';

const ROW_HEIGHT = 60;
// SwiftUIHost stops text growing at xxxLarge, which iOS scales by this much.
const MAX_TEXT_SCALE = 1.36;

export interface RecentPlacesProps {
  places: readonly SavedPlace[];
  from: LatLng | null;
  onChoose: (place: SavedPlace) => void;
}

/** The RECENT group. Sliding a row deletes its place. */
export function RecentPlaces({ places, from, onChoose }: RecentPlacesProps) {
  const unit = useDistanceUnit();
  const { fontScale } = useWindowDimensions();
  // A SwiftUI list never reports its height, so every row gets a set one.
  const rowHeight = Math.ceil(ROW_HEIGHT * Math.min(Math.max(fontScale, 1), MAX_TEXT_SCALE));

  if (places.length === 0) {
    return null;
  }

  return (
    <SettingsSection title="Recent">
      <SwiftUIHost style={{ height: places.length * rowHeight, alignSelf: 'stretch' }}>
        <List modifiers={[listStyle('plain'), scrollDisabled(), scrollContentBackground('hidden')]}>
          {places.map((place, index) => {
            const distance = from ? formatDistance(haversineMeters(from, place), unit) : null;
            const details = [place.detail, distance].filter((part) => part !== null).join(' · ');
            return (
              <SwipeActions key={`${place.label}-${place.lat}-${place.lng}`}>
                {/* Keep the default button style. With 'plain', sliding a second row taps it. */}
                <Button
                  onPress={() => onChoose(place)}
                  modifiers={[
                    accessibilityLabel(place.label),
                    accessibilityValue(details),
                    listRowBackground('transparent'),
                    listRowInsets({
                      top: 0,
                      leading: ROW_PADDING,
                      bottom: 0,
                      trailing: ROW_PADDING,
                    }),
                    listRowSeparator(
                      index === places.length - 1 ? 'hidden' : 'automatic',
                      'bottom',
                    ),
                  ]}
                >
                  <HStack
                    spacing={12}
                    modifiers={[frame({ height: rowHeight }), contentShape(shapes.rectangle())]}
                  >
                    <RoundSymbol icon={IconName.Clock} color={colors.fillControl} size={36} />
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
                      {place.detail ? (
                        <Text
                          modifiers={[
                            font({ textStyle: 'subheadline' }),
                            foregroundStyle(colors.textSecondary),
                            lineLimit(1),
                          ]}
                        >
                          {place.detail}
                        </Text>
                      ) : null}
                    </VStack>
                    <Spacer />
                    {distance ? (
                      <Text
                        modifiers={[
                          font({ textStyle: 'subheadline' }),
                          foregroundStyle(colors.textSecondary),
                          lineLimit(1),
                          layoutPriority(1),
                        ]}
                      >
                        {distance}
                      </Text>
                    ) : null}
                  </HStack>
                </Button>
                <SwipeActions.Actions>
                  <Button
                    role="destructive"
                    label="Delete"
                    onPress={() => useRecentPlacesStore.getState().deleteRecentPlace(place)}
                  />
                </SwipeActions.Actions>
              </SwipeActions>
            );
          })}
        </List>
      </SwiftUIHost>
    </SettingsSection>
  );
}
