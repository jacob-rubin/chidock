import { useMemo } from 'react';
import { LOOP } from '@/constants/mapCenter';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useCommutes } from '@/stores/commutesStore';
import { useCurrentPosition } from '@/stores/locationStore';
import { savedPlaces } from '@/utils/commutes/savedPlaces';

const DEBOUNCE_MS = 300;

export function usePlaceSuggestions(text: string) {
  const position = useCurrentPosition();
  const commutes = useCommutes();
  const saved = useMemo(() => savedPlaces(commutes), [commutes]);
  const query = useDebouncedValue(text.trim(), DEBOUNCE_MS);
  const places = usePlaceSearch(query, position ?? LOOP);

  return { position, saved, places: places.isEnabled ? places : null };
}
