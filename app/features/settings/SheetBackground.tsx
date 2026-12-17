import { LinearGradient } from 'expo-linear-gradient';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';

/** The glass gradient over the map color, as the design's sheets show. */
export function SheetBackground({ children }: PropsWithChildren) {
  return (
    <View style={styles.sheet}>
      <LinearGradient
        pointerEvents="none"
        colors={glass.gradientColors}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.mapBase,
    flex: 1,
  },
});
