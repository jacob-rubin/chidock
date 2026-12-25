import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { ROW_PADDING } from '@/components/ui/SettingsSection';
import { useDistanceUnit } from '@/stores/settingsStore';
import type { PlaceDetails } from '@/types/placeDetails';
import { formatDistance } from '@/utils/format';
import { TextVariant } from '@/theme/type';
import { PlaceNumber } from './PlaceNumber';

const ICON_SIZE = 32;
const ICON_GAP = 12;

/** Separator inset that lines up with the row text. */
export const PLACE_ROW_TEXT_INSET = ROW_PADDING + ICON_SIZE + ICON_GAP;

export interface PlaceRowProps {
  number: number;
  place: PlaceDetails;
  distanceMeters: number | null;
  onPress: () => void;
}

export function PlaceRow({ number, place, distanceMeters, onPress }: PlaceRowProps) {
  const unit = useDistanceUnit();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={place.label}
      onPress={onPress}
      className="min-h-[60px] flex-row items-center gap-[12px] px-[16px] py-[10px] active:opacity-60"
    >
      <PlaceNumber number={number} />
      <View className="flex-1 gap-[2px]">
        <AppText variant={TextVariant.Headline} numberOfLines={1}>
          {place.label}
        </AppText>
        {place.detail ? (
          <AppText variant={TextVariant.Secondary} numberOfLines={1}>
            {place.detail}
          </AppText>
        ) : null}
      </View>
      {distanceMeters !== null ? (
        <AppText variant={TextVariant.Secondary}>{formatDistance(distanceMeters, unit)}</AppText>
      ) : null}
    </Pressable>
  );
}
