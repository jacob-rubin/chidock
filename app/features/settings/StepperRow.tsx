import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { ROW_PADDING } from './SettingsSection';

export interface StepperRowProps {
  label: string;
  /** Completes the button labels, as in "Increase minimum bikes". */
  accessibilityName: string;
  value: number;
  min: number;
  max: number;
  /** Color of the value. */
  color: string;
  onChange: (value: number) => void;
}

export function StepperRow({
  label,
  accessibilityName,
  value,
  min,
  max,
  color,
  onChange,
}: StepperRowProps) {
  // iOS reads min/max/now as a percentage unless text is set.
  const accessibilityValue = { min, max, now: value, text: String(value) };

  return (
    <View style={styles.row}>
      <AppText style={styles.label}>{label}</AppText>
      <View style={styles.stepper}>
        <StepButton
          glyph="−"
          accessibilityLabel={`Decrease ${accessibilityName}`}
          accessibilityValue={accessibilityValue}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
        />
        <AppText color={color} style={styles.value}>
          {value}
        </AppText>
        <StepButton
          glyph="+"
          accessibilityLabel={`Increase ${accessibilityName}`}
          accessibilityValue={accessibilityValue}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}

interface StepButtonProps {
  glyph: string;
  accessibilityLabel: string;
  accessibilityValue: { min: number; max: number; now: number; text: string };
  disabled: boolean;
  onPress: () => void;
}

function StepButton({
  glyph,
  accessibilityLabel,
  accessibilityValue,
  disabled,
  onPress,
}: StepButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <AppText style={styles.glyph}>{glyph}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 58,
    paddingHorizontal: ROW_PADDING,
    paddingVertical: 10,
  },
  label: {
    flex: 1,
    fontSize: 17,
  },
  stepper: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: 18,
    flexDirection: 'row',
    height: 36,
  },
  button: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 38,
  },
  glyph: {
    fontSize: 20,
    fontWeight: '500',
  },
  value: {
    fontSize: 17,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    minWidth: 24,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.3,
  },
});
