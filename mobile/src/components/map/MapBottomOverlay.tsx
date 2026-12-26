import { useEffect } from 'react';
import { View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapOverlay } from '@/stores/mapStore';
import { layout } from '@/theme/layout';

/** Holds the content at the bottom of a map screen, so the map can keep Apple's logo and Legal link above it. */
export function MapBottomOverlay({ style, ...props }: Omit<ViewProps, 'onLayout'>) {
  const insets = useSafeAreaInsets();
  const setHeight = useMapOverlay((state) => state.setHeight);
  useEffect(() => () => setHeight(0), [setHeight]);

  return (
    <View
      {...props}
      pointerEvents="box-none"
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height - insets.bottom)}
      style={[{ paddingBottom: insets.bottom + layout.panelInset }, style]}
    />
  );
}
