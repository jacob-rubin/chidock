import { useEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useMapScene } from '@/stores/mapStore';

/** Reserves the bottom of the map for an overlay so MapKit keeps its logo and Legal link above it. */
export function useMapPadding(bottomOffset: number, onLayout?: (event: LayoutChangeEvent) => void) {
  const setBottomInset = useMapScene((state) => state.setBottomInset);
  useEffect(() => () => setBottomInset(0), [setBottomInset]);

  return (event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    setBottomInset(height ? bottomOffset + height : 0);
    onLayout?.(event);
  };
}
