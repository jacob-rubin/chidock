import { useEffect } from 'react';
import { useMapScene, type MapScene } from './scene';

/** One screen's markers, routes, and dimming. Leaving the screen clears them; the camera is separate. */
export function usePublishedScene({
  markers,
  routes,
  dimmed,
}: Pick<MapScene, 'markers' | 'routes' | 'dimmed'>): void {
  useEffect(() => {
    useMapScene.getState().setScene({ markers, routes, dimmed });
  }, [markers, routes, dimmed]);

  useEffect(() => () => useMapScene.getState().resetScene(), []);
}
