import { HStack, Spacer, Stepper, Text } from '@expo/ui/swift-ui';
import {
  accessibilityValue,
  font,
  foregroundStyle,
  labelsHidden,
  monospacedDigit,
} from '@expo/ui/swift-ui/modifiers';

export interface StepperRowProps {
  label: string;
  /** Names the stepper for VoiceOver, as in "minimum bikes". */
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
  return (
    <HStack spacing={12}>
      <Text>{label}</Text>
      <Spacer />
      <Text
        modifiers={[
          font({ textStyle: 'body', weight: 'bold' }),
          foregroundStyle(color),
          monospacedDigit(),
        ]}
      >
        {value}
      </Text>
      <Stepper
        label={accessibilityName}
        value={value}
        min={min}
        max={max}
        onValueChange={onChange}
        modifiers={[labelsHidden(), accessibilityValue(String(value))]}
      />
    </HStack>
  );
}
