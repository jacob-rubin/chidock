import { useMemo } from 'react';
import { searchCamera, searchMarkers, type SearchSceneInput } from '@/utils/map/searchScene';
import type { SceneRoute } from '@/types/mapTypes';
import { usePublishedScene } from './usePublishedScene';

const NO_ROUTES: SceneRoute[] = [];

/** Apple allows its place names on screen only beside the matching map, so every row has a pin. */
export function useSearchScene(
  { places, origin, destination, position }: SearchSceneInput,
  topPadding: number,
): void {
  const input = useMemo(
    () => ({ places, origin, destination, position }),
    [places, origin, destination, position],
  );
  const markers = useMemo(() => searchMarkers(input), [input]);
  const camera = useMemo(() => searchCamera(input, topPadding), [input, topPadding]);
  usePublishedScene({ markers, routes: NO_ROUTES, camera, dimmed: false });
}
