import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';
import { ROW_PADDING } from './SettingsSection';

const ICON_SLOT = 30;

export interface AddCommuteRowProps {
  disabled: boolean;
  onPress: () => void;
}

export function AddCommuteRow({ disabled, onPress }: AddCommuteRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add commute"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <View style={styles.icon}>
        <Icon name={IconName.Plus} size={22} color={colors.accentText} />
      </View>
      <AppText color={colors.accentText} style={styles.label}>
        Add commute
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: ROW_PADDING,
  },
  icon: {
    alignItems: 'center',
    width: ICON_SLOT,
  },
  label: {
    fontSize: 17,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.4,
  },
});
