import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';

export interface SettingsHeaderProps {
  onDone: () => void;
}

export function SettingsHeader({ onDone }: SettingsHeaderProps) {
  return (
    <View style={styles.header}>
      <AppText variant={TextVariant.LargeTitle} accessibilityRole="header">
        Settings
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done"
        onPress={onDone}
        style={({ pressed }) => [styles.done, pressed && styles.pressed]}
      >
        <AppText color={colors.white} style={styles.doneLabel}>
          Done
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  done: {
    backgroundColor: colors.accent,
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  doneLabel: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.8,
  },
});
