import { commuteIconStyles } from '@/components/commute/iconStyles';
import { useDistanceUnit } from '@/stores/settingsStore';
import type { SavedPlace } from '@/types/commuteTypes';
import { commuteIcon } from '@/utils/commutes/commuteName';
import { formatDistance } from '@/utils/format';
import { SearchRow } from './SearchRow';

export interface SavedPlaceRowProps {
  place: SavedPlace;
  /** Straight-line meters from the rider, when known. */
  distanceMeters: number | null;
  onPress: () => void;
}

export function SavedPlaceRow({ place, distanceMeters, onPress }: SavedPlaceRowProps) {
  const unit = useDistanceUnit();
  const { icon, backgroundClass } = commuteIconStyles[commuteIcon(place.label)];
  const parts = [
    place.detail,
    distanceMeters === null ? null : formatDistance(distanceMeters, unit),
  ];
  const subtitle = parts.filter((part) => part !== null).join(' · ') || null;

  return (
    <SearchRow
      title={place.label}
      subtitle={subtitle}
      icon={icon}
      iconBackgroundClass={backgroundClass}
      onPress={onPress}
    />
  );
}
