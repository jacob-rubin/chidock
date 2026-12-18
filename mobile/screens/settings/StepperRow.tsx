import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';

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
    <View className="min-h-[58px] flex-row items-center gap-[12px] px-[16px] py-[10px]">
      <AppText className="flex-1 !text-[17px]">{label}</AppText>
      <View className="h-[36px] flex-row items-center rounded-[18px] bg-fillControl">
        <StepButton
          glyph="−"
          accessibilityLabel={`Decrease ${accessibilityName}`}
          accessibilityValue={accessibilityValue}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
        />
        <AppText
          color={color}
          className="min-w-[24px] text-center !text-[17px] font-bold"
          style={{ fontVariant: ['tabular-nums'] }}
        >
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
      className={`h-[36px] w-[38px] items-center justify-center ${disabled ? 'opacity-30' : 'active:opacity-60'}`}
    >
      <AppText className="!text-[20px] font-medium">{glyph}</AppText>
    </Pressable>
  );
}
