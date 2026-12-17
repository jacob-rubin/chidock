import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/lib/theme/colors';
import { GlassSurface } from '@/components/ui/GlassSurface';

const SIZE = 54;
const STAR_PATH = 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z';

export interface StarButtonProps {
  saved: boolean;
  onPress: () => void;
}

/** Saves the trip as a commute; filled and inert once it is one. */
export function StarButton({ saved, onPress }: StarButtonProps) {
  const color = saved ? colors.accentText : colors.textPrimary;

  return (
    <GlassSurface radius={SIZE / 2} style={styles.surface}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? 'Saved commute' : 'Save as commute'}
        accessibilityState={{ disabled: saved, selected: saved }}
        disabled={saved}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path
            d={STAR_PATH}
            fill={saved ? color : 'none'}
            stroke={color}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    height: SIZE,
    width: SIZE,
  },
  button: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
