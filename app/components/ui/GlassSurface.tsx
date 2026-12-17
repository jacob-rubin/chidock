import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { glass } from '@/lib/theme/glass';

export interface GlassSurfaceProps extends PropsWithChildren {
  radius: number;
  style?: StyleProp<ViewStyle>;
}

export function GlassSurface({ radius, style, children }: GlassSurfaceProps) {
  return (
    <View style={[styles.container, { borderRadius: radius }, glass.shadow, style]}>
      <BlurView
        pointerEvents="none"
        tint="dark"
        intensity={glass.blurIntensity}
        style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={glass.gradientColors}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: radius, borderColor: glass.borderColor, borderWidth: glass.borderWidth },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
});
