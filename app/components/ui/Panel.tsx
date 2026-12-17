import { StyleSheet, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '@/lib/theme/layout';
import { GlassSurface } from './GlassSurface';

export function Panel({ children, style, ...props }: ViewProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      {...props}
      style={[styles.position, { bottom: layout.panelInset + insets.bottom }, style]}
    >
      <GlassSurface radius={layout.panelRadius}>
        <View style={styles.content}>{children}</View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  position: {
    left: layout.panelInset,
    position: 'absolute',
    right: layout.panelInset,
  },
  content: {
    gap: 10,
    paddingBottom: 16,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
});
