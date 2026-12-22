import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';
import { glass } from '@/theme/glass';

export interface SheetBackgroundProps extends PropsWithChildren {
  /** Full-screen modals have nothing behind them to show through. */
  fullScreen?: boolean;
}

/** Clear where iOS draws a glass sheet, and the glass gradient over the map color elsewhere. */
export function SheetBackground({ fullScreen = false, children }: SheetBackgroundProps) {
  if (isGlassEffectAPIAvailable() && !fullScreen) {
    return <View className="flex-1">{children}</View>;
  }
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
