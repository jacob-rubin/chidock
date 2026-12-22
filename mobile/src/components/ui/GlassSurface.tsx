import { GlassView } from 'expo-glass-effect';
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

/** A floating piece of Liquid Glass. */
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
