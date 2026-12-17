import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { UseQueryResult } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import type { Place } from '@/lib/api/types';
import { ROW_PADDING, SettingsSection } from '@/features/settings/SettingsSection';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { MessageRow, PLACE_ROW_TEXT_INSET, PlaceRow } from './rows';

export interface PlaceResultsProps {
  places: UseQueryResult<Place[]>;
  from: LatLng | null;
  onChoose: (place: Place) => void;
}

/** The PLACES group: results, or the searching, empty, and failed states. */
export function PlaceResults({ places, from, onChoose }: PlaceResultsProps) {
  // A previous query's places stay on `data` while the next one loads. That is still searching.
  const list = places.isError || places.isPlaceholderData ? null : places.data;

  return (
    <SettingsSection
      title="Places"
      caption={list && list.length > 0 ? 'Results near Chicago' : undefined}
      separatorInset={PLACE_ROW_TEXT_INSET}
    >
      {places.isError ? (
        <View style={styles.failure}>
          <AppText color={colors.textSecondary}>Search isn&apos;t available right now.</AppText>
          <View style={styles.retry}>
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

const styles = StyleSheet.create({
  failure: {
    paddingHorizontal: ROW_PADDING,
    paddingTop: 16,
  },
  retry: {
    alignItems: 'flex-start',
  },
});
