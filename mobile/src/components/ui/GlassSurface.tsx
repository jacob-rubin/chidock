import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, type PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { glass } from '@/theme/glass';

export interface GlassSurfaceProps extends PropsWithChildren {
  radius: number;
  /** Lets the glass react to touch; set it on controls. */
  interactive?: boolean;
  tintColor?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

const InsideGlass = createContext(false);

/** Liquid Glass on iOS 26 and later, and a blur that imitates it on earlier versions. */
export function GlassSurface({
  radius,
  interactive = false,
  tintColor,
  style,
  className = '',
  children,
}: GlassSurfaceProps) {
  const nested = useContext(InsideGlass);
  const radiusStyle = { borderRadius: radius };

  if (!isGlassEffectAPIAvailable()) {
    return (
      <View className={`relative ${className}`} style={[radiusStyle, glass.shadow, style]}>
        <BlurView
          pointerEvents="none"
          tint="dark"
          intensity={glass.blurIntensity}
          className="absolute inset-0 overflow-hidden"
          style={radiusStyle}
        />
        <LinearGradient
          pointerEvents="none"
          colors={tintColor ? [tintColor, tintColor] : glass.gradientColors}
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

  // Glass can't sample other glass, so a surface inside a panel is a plain fill.
  if (nested) {
    return (
      <View
        className={`bg-fillCard ${className}`}
        style={[radiusStyle, tintColor ? { backgroundColor: tintColor } : null, style]}
      >
        {children}
      </View>
    );
  }

  return (
    <InsideGlass value>
      <GlassView
        colorScheme="dark"
        isInteractive={interactive}
        tintColor={tintColor ?? glass.tint}
        className={className}
        style={[radiusStyle, style]}
      >
        {children}
      </GlassView>
    </InsideGlass>
  );
}
