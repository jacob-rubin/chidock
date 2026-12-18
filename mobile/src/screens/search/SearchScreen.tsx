import { haversineMeters } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { usePlaceSuggestions } from '@/hooks/usePlaceSuggestions';

export function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const { places, position, saved } = usePlaceSuggestions(text);
  const setRequest = useJourney((state) => state.setRequest);
  const matches = matchSavedPlaces(saved, text);

  const choose = (destination: JourneyEndpoint) => {
    // Search opens only with location granted; the first fix arrives almost at once.
    if (!position) {
      return;
    }
    setRequest({ origin: currentLocationOrigin(position), destination, commuteId: null });
    router.navigate('/results');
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
        {places ? (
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
