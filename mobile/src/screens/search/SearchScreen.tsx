import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOOP } from '@/constants';
import { useSearchScene } from '@/hooks/map/useSearchScene';
import { usePlaceList } from '@/hooks/usePlaceList';
import { useCurrentPosition } from '@/stores/locationStore';
import { useRecentPlacesStore } from '@/stores/recentPlacesStore';
import { currentLocationOrigin } from '@/utils/journey/currentLocationOrigin';
import { useJourney } from '@/stores/journeyStore';
import type { JourneyEndpoint } from '@/types/journeyTypes';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { PlaceResults } from '@/components/search/PlaceResults';
import { SearchField } from '@/components/search/SearchField';
import { SearchPanel } from '@/components/search/SearchPanel';
import { layout } from '@/theme/layout';
import { PlanScreen } from './PlanScreen';

// Keeps the top pins below the search field.
const PIN_CLEARANCE = 32;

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
  const list = usePlaceList(text, position ?? LOOP);
  useSearchScene(
    { places: list.listed, origin: null, destination: null, position },
    layout.searchBarHeight + PIN_CLEARANCE,
  );

  const choose = (destination: JourneyEndpoint) => {
    useRecentPlacesStore.getState().addRecentPlace(destination);
    if (!position) {
      onMissingPosition(destination);
      return;
    }
    useJourney
      .getState()
      .setRequest({ origin: currentLocationOrigin(position), destination, commuteId: null });
    // Goes back to Results when Search was opened from there, and replaces Search otherwise.
    router.dismissTo('/results');
  };

  const hasContent = list.listed.length > 0 || list.search.isEnabled;

  return (
    <View className="flex-1" pointerEvents="box-none">
      <View
        className="flex-row items-center gap-[14px] px-[16px]"
        style={{ paddingTop: insets.top + 4 }}
        pointerEvents="box-none"
      >
        <SearchField value={text} onChangeText={setText} />
        <Button
          kind={ButtonKind.Secondary}
          size={ButtonSize.Compact}
          label="Cancel"
          onPress={() => router.back()}
        />
      </View>
      <SearchPanel>
        {hasContent ? <PlaceResults list={list} from={position} onChoose={choose} /> : null}
      </SearchPanel>
    </View>
  );
}
