import { haversineMeters } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '@/constants/mapCenter';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { useCommutes } from '@/stores/commutesStore';
import { useCurrentPosition } from '@/stores/locationStore';
import { savedPlaces } from '@/utils/commutes/savedPlaces';
import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { useJourney } from '@/stores/journeyStore';
import type { JourneyEndpoint } from '@/types/journeyTypes';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { SheetBackground } from '@/components/ui/SheetBackground';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { matchSavedPlaces } from '@/utils/search/searchLogic';
import { PlaceResults } from '@/components/search/PlaceResults';
import { SavedPlaceRow } from '@/components/search/SavedPlaceRow';
import { PLACE_ROW_TEXT_INSET } from '@/components/search/SearchRow';
import { SearchField } from '@/components/search/SearchField';
import { PlanScreen } from './PlanScreen';

export function SearchScreen() {
  const [destination, setDestination] = useState<JourneyEndpoint | null>(null);
  return destination ? (
    <PlanScreen initialDestination={destination} />
  ) : (
    <DestinationSearch onMissingPosition={setDestination} />
  );
}

function DestinationSearch({
  onMissingPosition,
}: {
  onMissingPosition: (place: JourneyEndpoint) => void;
}) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const position = useCurrentPosition();
  const commutes = useCommutes();
  const saved = useMemo(() => savedPlaces(commutes), [commutes]);
  const places = usePlaceSearch(text, position ?? LOOP);
  const matches = matchSavedPlaces(saved, text);

  const choose = (destination: JourneyEndpoint) => {
    if (!position) {
      onMissingPosition(destination);
      return;
    }
    useJourney
      .getState()
      .setRequest({ origin: currentLocationOrigin(position), destination, commuteId: null });
    // Search is a modal over the map. navigate() changes the map underneath and leaves this sheet up.
    router.dismissTo('/results');
  };

  return (
    <SheetBackground>
      <View
        className="flex-row items-center gap-[14px] px-[16px]"
        style={{ paddingTop: insets.top + 4 }}
      >
        <SearchField value={text} onChangeText={setText} />
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <AppText color={colors.accentText} className="text-[17px]">
            Cancel
          </AppText>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="px-[16px]"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        {matches.length > 0 ? (
          <SettingsSection title="Saved" separatorInset={PLACE_ROW_TEXT_INSET}>
            {matches.map((place) => (
              <SavedPlaceRow
                key={`${place.label}-${place.lat}-${place.lng}`}
                place={place}
                distanceMeters={position ? haversineMeters(position, place) : null}
                onPress={() => choose(place)}
              />
            ))}
          </SettingsSection>
        ) : null}
        {places.isEnabled ? (
          <PlaceResults
            places={places}
            from={position}
            onChoose={({ name, address, lat, lng }) =>
              choose({ label: name, detail: address, lat, lng })
            }
          />
        ) : null}
      </ScrollView>
    </SheetBackground>
  );
}
