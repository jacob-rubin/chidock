import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '@/constants/mapCenter';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { useCurrentPosition } from '@/stores/locationStore';
import { useRecentPlaces, useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { useJourney } from '@/stores/journeyStore';
import type { JourneyEndpoint } from '@/types/journeyTypes';
import { FullScreenBackground } from '@/components/ui/FullScreenBackground';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { matchPlaces } from '@/utils/search/searchLogic';
import { PlaceResults } from '@/components/search/PlaceResults';
import { RecentPlaces } from '@/components/search/RecentPlaces';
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
  const places = usePlaceSearch(text, position ?? LOOP);
  const recent = matchPlaces(useRecentPlaces(), text);

  const choose = (destination: JourneyEndpoint) => {
    useRecentPlacesStore.getState().addRecentPlace(destination);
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
    <FullScreenBackground>
      <View
        className="flex-row items-center gap-[14px] px-[16px]"
        style={{ paddingTop: insets.top + 4 }}
      >
        <SearchField value={text} onChangeText={setText} />
        <Button
          kind={ButtonKind.Text}
          size={ButtonSize.Compact}
          label="Cancel"
          onPress={() => router.back()}
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="px-[16px]"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <RecentPlaces places={recent} from={position} onChoose={choose} />
        {places.isEnabled ? (
          <PlaceResults
            places={places}
            recent={recent}
            from={position}
            onChoose={({ name, address, lat, lng }) =>
              choose({ label: name, detail: address, lat, lng })
            }
          />
        ) : null}
      </ScrollView>
    </FullScreenBackground>
  );
}
