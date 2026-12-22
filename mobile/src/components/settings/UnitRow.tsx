import { HStack, Picker, Spacer, Text } from '@expo/ui/swift-ui';
import { fixedSize, labelsHidden, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { DistanceUnit } from '@/types/distanceUnit';

export interface UnitRowProps {
  value: DistanceUnit;
  onChange: (unit: DistanceUnit) => void;
}

const options: readonly { unit: DistanceUnit; label: string }[] = [
  { unit: DistanceUnit.Imperial, label: 'Miles' },
  { unit: DistanceUnit.Metric, label: 'Kilometers' },
];

export function UnitRow({ value, onChange }: UnitRowProps) {
  return (
    <HStack>
      <Text>Distance</Text>
      <Spacer />
      <Picker
        label="Distance unit"
        selection={value}
        onSelectionChange={onChange}
        modifiers={[pickerStyle('segmented'), labelsHidden(), fixedSize()]}
      >
        {options.map(({ unit, label }) => (
          <Text key={unit} modifiers={[tag(unit)]}>
            {label}
          </Text>
        ))}
      </Picker>
    </HStack>
  );
}
