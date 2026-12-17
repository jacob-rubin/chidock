import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';

export function Card({ children, style, ...props }: ViewProps) {
  return (
    <View {...props} style={[styles.card, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.fillCard,
    borderRadius: layout.cardRadius,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
