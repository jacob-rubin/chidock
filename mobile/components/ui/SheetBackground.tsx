import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';
import { glass } from '@/lib/theme/glass';

/** The glass gradient over the map color, as the design's sheets show. */
export function SheetBackground({ children }: PropsWithChildren) {
  return (
    <View className="flex-1 bg-mapBase">
      <LinearGradient
        pointerEvents="none"
        colors={glass.gradientColors}
        className="absolute inset-0"
      />
      {children}
    </View>
  );
}
