import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { glass } from '@/lib/theme/glass';

export interface GlassSurfaceProps extends PropsWithChildren {
  radius: number;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function GlassSurface({ radius, style, className, children }: GlassSurfaceProps) {
  const radiusStyle = { borderRadius: radius };

  return (
    <View className={`relative ${className ?? ''}`} style={[radiusStyle, glass.shadow, style]}>
      <BlurView
        pointerEvents="none"
        tint="dark"
        intensity={glass.blurIntensity}
        className="absolute inset-0 overflow-hidden"
        style={radiusStyle}
      />
      <LinearGradient
        pointerEvents="none"
        colors={glass.gradientColors}
        className="absolute inset-0"
        style={radiusStyle}
      />
      <View
        pointerEvents="none"
        className="absolute inset-0 border border-[rgba(255,255,255,0.13)]"
        style={radiusStyle}
      />
      {children}
    </View>
  );
}
