import { Alert } from 'react-native';
import { MAX_SAVED_PLACES } from '@/constants';
import {
  SavedPlaceStoreError,
  useSavedPlaceAt,
  useSavedPlacesStore,
} from '@/stores/savedPlacesStore';
import type { SavedPlace } from '@/types/savedPlace';

export function useSavedPlaceToggle(destination: SavedPlace) {
  const savedPlace = useSavedPlaceAt(destination);

  const toggle = () => {
    const store = useSavedPlacesStore.getState();
    if (savedPlace) {
      store.deleteSavedPlace(savedPlace.id);
      return;
    }
    const result = store.addSavedPlace(destination);
    if (!result.ok && result.error === SavedPlaceStoreError.Limit) {
      Alert.alert(
        'Saved places full',
        `You can save up to ${MAX_SAVED_PLACES} places. Remove one in Settings to add another.`,
      );
    }
  };

  return {
    saved: savedPlace !== undefined,
    destinationLabel: savedPlace?.name ?? destination.label,
    toggle,
  };
}
