import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

const GRADIENT = ['rgba(62,64,70,0.64)', 'rgba(34,36,42,0.52)'] as const;

/** The backdrop of the full-screen search and plan modals. */
export function FullScreenBackground({ children }: PropsWithChildren) {
  return (
    <View className="flex-1 bg-mapBase">
      <LinearGradient pointerEvents="none" colors={GRADIENT} className="absolute inset-0" />
      {children}
    </View>
  );
}
