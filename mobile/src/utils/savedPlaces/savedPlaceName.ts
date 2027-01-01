import { MAX_SAVED_PLACE_NAME_LENGTH } from '@/constants';
import { SavedPlaceNameError, type SavedDestination } from '@/types/savedPlaceTypes';

export function validateSavedPlaceName(name: string): SavedPlaceNameError | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return SavedPlaceNameError.Empty;
  }
  return trimmed.length > MAX_SAVED_PLACE_NAME_LENGTH ? SavedPlaceNameError.TooLong : null;
}

export function savedPlaceSubtitle({
  name,
  place,
}: Pick<SavedDestination, 'name' | 'place'>): string {
  if (name === place.label) {
    return place.detail ?? place.label;
  }
  return place.detail ? `${place.label} · ${place.detail}` : place.label;
}
