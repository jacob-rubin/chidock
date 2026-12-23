import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { UseQueryResult } from '@tanstack/react-query';
import { View } from 'react-native';
import type { Place } from '@/services/api/types';
import type { SavedPlace } from '@/types/commuteTypes';
import { isSamePlace } from '@/utils/search/recentPlaces';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { MessageRow } from './MessageRow';
import { PlaceRow } from './PlaceRow';
import { PLACE_ROW_TEXT_INSET } from './SearchRow';

export interface PlaceResultsProps {
  places: UseQueryResult<Place[]>;
  /** Recent places already on screen, left out of the results. */
  recent: readonly SavedPlace[];
  from: LatLng | null;
  onChoose: (place: Place) => void;
}

/** The PLACES group: results, or the searching, empty, and failed states. */
export function PlaceResults({ places, recent, from, onChoose }: PlaceResultsProps) {
  // A previous query's places stay on `data` while the next one loads. That is still searching.
  const found = places.isError || places.isPlaceholderData ? null : places.data;
  const list = found?.filter(
    ({ name, lat, lng }) => !recent.some((place) => isSamePlace(place, { label: name, lat, lng })),
  );

  if (found && found.length > 0 && list?.length === 0) {
    return null;
  }

  return (
    <SettingsSection
      title="Places"
      caption={list && list.length > 0 ? 'Results near Chicago' : undefined}
      separatorInset={PLACE_ROW_TEXT_INSET}
    >
      {places.isError ? (
        <View className="px-[16px] pt-[16px]">
          <AppText color={colors.textSecondary}>Search isn&apos;t available right now.</AppText>
          <View className="flex-row">
            <Button
              kind={ButtonKind.Text}
              label="Try again"
              onPress={() => void places.refetch()}
            />
          </View>
        </View>
      ) : !list ? (
        <MessageRow>Searching…</MessageRow>
      ) : list.length === 0 ? (
        <MessageRow>No places found</MessageRow>
      ) : (
        list.map((place, index) => (
          <PlaceRow
            key={`${place.name}-${index}`}
            place={place}
            distanceMeters={from ? haversineMeters(from, place) : null}
            onPress={() => onChoose(place)}
          />
        ))
      )}
    </SettingsSection>
  );
}
