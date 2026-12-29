import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { Place } from '@/services/api/types';
import type { SavedPlace } from '@/types/savedPlace';
import { excludeRecentPlaces, toSavedPlace } from '@/utils/search/recentPlaces';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { MessageRow } from './MessageRow';
import { PLACE_ROW_TEXT_INSET, PlaceRow } from './PlaceRow';
import { RecentPlaces } from './RecentPlaces';

export function searchResults(places: UseQueryResult<Place[]>, recent: readonly SavedPlace[]) {
  // Placeholder data belongs to the previous query.
  const results =
    places.isEnabled && places.isSuccess && !places.isPlaceholderData
      ? places.data.map(toSavedPlace)
      : [];
  const visibleResults = excludeRecentPlaces(results, recent);
  return { visibleResults, allResultsInRecent: results.length > 0 && visibleResults.length === 0 };
}

export interface PlaceResultsProps extends ReturnType<typeof searchResults> {
  places: UseQueryResult<Place[]>;
  recent: readonly SavedPlace[];
  from: LatLng | null;
  onChoose: (place: SavedPlace) => void;
}

export function PlaceResults({
  places,
  recent,
  from,
  onChoose,
  visibleResults,
  allResultsInRecent,
}: PlaceResultsProps) {
  const recentSection = <RecentPlaces places={recent} from={from} onChoose={onChoose} />;

  if (!places.isEnabled || allResultsInRecent) {
    return recentSection;
  }

  let content: ReactNode;
  if (places.isError) {
    content = (
      <View className="px-[16px] pt-[16px]">
        <AppText color={colors.textSecondary}>Search isn&apos;t available right now.</AppText>
        <View className="flex-row">
          <Button kind={ButtonKind.Text} label="Try again" onPress={() => void places.refetch()} />
        </View>
      </View>
    );
  } else if (places.isPending || places.isPlaceholderData) {
    content = <MessageRow>Searching…</MessageRow>;
  } else if (visibleResults.length === 0) {
    content = <MessageRow>No places found</MessageRow>;
  } else {
    content = visibleResults.map((place, index) => (
      <PlaceRow
        key={`${place.label}-${index}`}
        place={place}
        distanceMeters={from ? haversineMeters(from, place) : null}
        onPress={() => onChoose(place)}
      />
    ));
  }

  return (
    <>
      {recentSection}
      <SettingsSection
        title="Places"
        caption={visibleResults.length > 0 ? 'Results near Chicago' : undefined}
        separatorInset={PLACE_ROW_TEXT_INSET}
      >
        {content}
      </SettingsSection>
    </>
  );
}
