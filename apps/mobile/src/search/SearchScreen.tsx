import { haversineMeters } from '@chidock/shared/mobile';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '../geo/constants';
import { currentLocationOrigin, useJourney, type JourneyEndpoint } from '../journey/journey';
import { useCurrentPosition } from '../location/position';
import { SettingsSection } from '../settings/SettingsSection';
import { SheetBackground } from '../settings/SheetBackground';
import { savedPlaces } from '../storage/commuteRules';
import { useCommutes } from '../storage/commutesStore';
import { colors } from '../theme/colors';
import { layout } from '../theme/layout';
import { AppText } from '../ui/AppText';
import { matchSavedPlaces, MIN_QUERY_LENGTH } from './logic';
import { PlanPurpose } from './purpose';
import { PlaceResults } from './PlaceResults';
import { PLACE_ROW_TEXT_INSET, SavedPlaceRow } from './rows';
import { SearchField } from './SearchField';
import { useDebouncedValue } from './useDebouncedValue';
import { usePlaceSearch } from './usePlaceSearch';

const DEBOUNCE_MS = 300;

export function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const query = useDebouncedValue(text.trim(), DEBOUNCE_MS);
  const position = useCurrentPosition();
  const commutes = useCommutes();
  const places = usePlaceSearch(query, position ?? LOOP);
  const setRequest = useJourney((state) => state.setRequest);
  const saved = useMemo(() => matchSavedPlaces(savedPlaces(commutes), text), [commutes, text]);

  const choose = (destination: JourneyEndpoint) => {
    if (!position) {
      router.navigate({
        pathname: '/plan',
        params: {
          purpose: PlanPurpose.Ride,
          toLabel: destination.label,
          toDetail: destination.detail ?? '',
          toLat: String(destination.lat),
          toLng: String(destination.lng),
        },
      });
      return;
    }
    setRequest({ origin: currentLocationOrigin(position), destination, commuteId: null });
    router.navigate('/results');
  };

  return (
    <SheetBackground>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <SearchField value={text} onChangeText={setText} />
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
          <AppText color={colors.accentText} style={styles.cancel}>
            Cancel
          </AppText>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      >
        {saved.length > 0 ? (
          <SettingsSection title="Saved" separatorInset={PLACE_ROW_TEXT_INSET}>
            {saved.map((place) => (
              <SavedPlaceRow
                key={`${place.label}-${place.lat}-${place.lng}`}
                place={place}
                distanceMeters={position ? haversineMeters(position, place) : null}
                onPress={() => choose(place)}
              />
            ))}
          </SettingsSection>
        ) : null}
        {query.length >= MIN_QUERY_LENGTH ? (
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

const styles = StyleSheet.create({
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: layout.screenMargin,
  },
  cancel: {
    fontSize: 17,
  },
  content: {
    paddingHorizontal: layout.screenMargin,
  },
});
