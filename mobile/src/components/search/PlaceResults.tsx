import { haversineMeters, type LatLng } from '@chidock/shared/mobile';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { PlaceList } from '@/hooks/usePlaceList';
import type { PlaceDetails } from '@/types/placeDetails';
import { SettingsSection } from '@/components/ui/SettingsSection';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { MessageRow } from './MessageRow';
import { PLACE_ROW_TEXT_INSET, PlaceRow } from './PlaceRow';
import { RecentPlaces } from './RecentPlaces';

export interface PlaceResultsProps {
  list: PlaceList;
  from: LatLng | null;
  onChoose: (place: PlaceDetails) => void;
}

export function PlaceResults({
  list: { search, recent, results },
  from,
  onChoose,
}: PlaceResultsProps) {
  const recentSection = <RecentPlaces places={recent} from={from} onChoose={onChoose} />;

  const isCurrent = search.isSuccess && !search.isPlaceholderData;
  const allResultsInRecent = isCurrent && search.data.length > 0 && results.length === 0;
  if (!search.isEnabled || allResultsInRecent) {
    return recentSection;
  }

  let content: ReactNode;
  if (search.isError) {
    content = (
      <View className="px-[16px] pt-[16px]">
        <AppText color={colors.textSecondary}>Search isn&apos;t available right now.</AppText>
        <View className="flex-row">
          <Button kind={ButtonKind.Text} label="Try again" onPress={() => void search.refetch()} />
        </View>
      </View>
    );
  } else if (!isCurrent) {
    content = <MessageRow>Searching…</MessageRow>;
  } else if (results.length === 0) {
    content = <MessageRow>No places found</MessageRow>;
  } else {
    content = results.map((place, index) => (
      <PlaceRow
        key={`${place.label}-${index}`}
        number={recent.length + index + 1}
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
        caption={results.length > 0 ? 'Results near Chicago' : undefined}
        separatorInset={PLACE_ROW_TEXT_INSET}
      >
        {content}
      </SettingsSection>
    </>
  );
}
