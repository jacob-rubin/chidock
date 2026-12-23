import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';
import { ROW_PADDING } from '@/components/ui/SettingsSection';
import { useDistanceUnit } from '@/stores/settingsStore';
import type { SavedPlace } from '@/types/savedPlace';
import { formatDistance } from '@/utils/format';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';

const ICON_SIZE = 36;
const ICON_GAP = 12;

/** Separator inset that lines up with the row text. */
export const PLACE_ROW_TEXT_INSET = ROW_PADDING + ICON_SIZE + ICON_GAP;

export interface PlaceRowProps {
  place: SavedPlace;
  distanceMeters: number | null;
  onPress: () => void;
}

export function PlaceRow({ place, distanceMeters, onPress }: PlaceRowProps) {
  const unit = useDistanceUnit();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={place.label}
      onPress={onPress}
      className="min-h-[60px] flex-row items-center gap-[12px] px-[16px] py-[10px] active:opacity-60"
    >
      <View className="h-[36px] w-[36px] items-center justify-center rounded-[18px] bg-danger">
        <Icon name={IconName.Pin} size={17} color={colors.white} strokeWidth={2.4} />
      </View>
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
