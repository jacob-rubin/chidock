import { useEffect, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useMapCover } from '@/stores/mapCoverStore';

export function useMapBottomCover(gapBelow = 0): (event: LayoutChangeEvent) => void {
  const [owner] = useState(() => Symbol('map-cover'));
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (height !== null) useMapCover.getState().cover(owner, height + gapBelow);
  }, [owner, height, gapBelow]);
  useEffect(() => () => useMapCover.getState().uncover(owner), [owner]);

  return (event) => setHeight(event.nativeEvent.layout.height);
}
