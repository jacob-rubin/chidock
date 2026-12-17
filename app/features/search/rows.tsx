import { Pressable, StyleSheet, View } from 'react-native';
import type { Place } from '@/lib/api/types';
import { formatDistance } from '@/lib/format';
import { commuteIconStyles } from '@/features/settings/CommuteRow';
import { ROW_PADDING } from '@/features/settings/SettingsSection';
import { commuteIcon } from '@/lib/storage/commuteRules';
import type { SavedPlace } from '@/lib/storage/types';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';

const ICON_SIZE = 36;
const ICON_GAP = 12;

/** Separator inset that lines up with the row text. */
export const PLACE_ROW_TEXT_INSET = ROW_PADDING + ICON_SIZE + ICON_GAP;

interface RowProps {
  title: string;
  subtitle: string | null;
  trailing?: string | null;
  icon: IconName;
  iconBackground: string;
  onPress: () => void;
}

function Row({ title, subtitle, trailing, icon, iconBackground, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: iconBackground }]}>
        <Icon name={icon} size={17} color={colors.white} strokeWidth={2.4} />
      </View>
      <View style={styles.text}>
        <AppText variant={TextVariant.Headline} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant={TextVariant.Secondary} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ? <AppText variant={TextVariant.Secondary}>{trailing}</AppText> : null}
    </Pressable>
  );
}

export interface SavedPlaceRowProps {
  place: SavedPlace;
  /** Straight-line meters from the rider, when known. */
  distanceMeters: number | null;
  onPress: () => void;
}

export function SavedPlaceRow({ place, distanceMeters, onPress }: SavedPlaceRowProps) {
  const { icon, background } = commuteIconStyles[commuteIcon(place.label)];
  const parts = [place.detail, distanceMeters === null ? null : formatDistance(distanceMeters)];
  const subtitle = parts.filter((part) => part !== null).join(' · ') || null;

  return (
    <Row
      title={place.label}
      subtitle={subtitle}
      icon={icon}
      iconBackground={background}
      onPress={onPress}
    />
  );
}

export interface PlaceRowProps {
  place: Place;
  distanceMeters: number | null;
  onPress: () => void;
}

export function PlaceRow({ place, distanceMeters, onPress }: PlaceRowProps) {
  return (
    <Row
      title={place.name}
      subtitle={place.address}
      trailing={distanceMeters === null ? null : formatDistance(distanceMeters)}
      icon={IconName.Pin}
      iconBackground={colors.danger}
      onPress={onPress}
    />
  );
}

export function MessageRow({ children }: { children: string }) {
  return (
    <View style={styles.message}>
      <AppText color={colors.textSecondary}>{children}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: ICON_GAP,
    minHeight: 60,
    paddingHorizontal: ROW_PADDING,
    paddingVertical: 10,
  },
  icon: {
    alignItems: 'center',
    borderRadius: ICON_SIZE / 2,
    height: ICON_SIZE,
    justifyContent: 'center',
    width: ICON_SIZE,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  message: {
    gap: 4,
    paddingHorizontal: ROW_PADDING,
    paddingVertical: 16,
  },
  pressed: {
    opacity: 0.6,
  },
});
