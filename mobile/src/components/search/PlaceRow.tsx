import type { Place } from '@/services/api/types';
import { IconName } from '@/components/ui/Icon';
import { formatDistance } from '@/utils/format';
import { SearchRow } from './SearchRow';

export interface PlaceRowProps {
  place: Place;
  distanceMeters: number | null;
  onPress: () => void;
}

export function PlaceRow({ place, distanceMeters, onPress }: PlaceRowProps) {
  return (
    <SearchRow
      title={place.name}
      subtitle={place.address}
      trailing={distanceMeters === null ? null : formatDistance(distanceMeters)}
      icon={IconName.Pin}
      iconBackgroundClass="bg-danger"
      onPress={onPress}
    />
  );
}
