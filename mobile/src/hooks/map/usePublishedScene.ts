import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useMapScene } from '@/stores/mapStore';
import type { MapScene } from '@/types/mapTypes';

export function usePublishedScene({ markers, routes, dimmed, camera }: MapScene): void {
  const [owner] = useState(() => Symbol('map-scene'));
  const focused = useIsFocused();

  useEffect(() => {
    if (focused) {
      useMapScene.getState().publish(owner, { markers, routes, dimmed, camera });
    }
  }, [focused, markers, routes, dimmed, camera, owner]);

  // A sheet blurs its parent. Keep the scene until the owner unmounts.
  useEffect(() => () => useMapScene.getState().resetScene(owner), [owner]);
}
