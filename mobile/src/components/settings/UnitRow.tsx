import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/theme/colors';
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
    <View className="min-h-[58px] flex-row items-center gap-[12px] px-[16px] py-[10px]">
      <AppText className="flex-1 !text-[17px]">Distance</AppText>
      <View
        accessibilityRole="radiogroup"
        className="h-[36px] flex-row items-center rounded-[18px] bg-fillControl p-[2px]"
      >
        {options.map((option) => {
          const checked = value === option.unit;
          return (
            <Pressable
              key={option.unit}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked }}
              onPress={() => onChange(option.unit)}
              className={`h-[32px] items-center justify-center rounded-[16px] px-[12px] ${
                checked ? 'bg-accent' : 'active:opacity-60'
              }`}
            >
              <AppText
                color={checked ? colors.white : colors.textSecondary}
                className={`!text-[14px] ${checked ? 'font-semibold' : 'font-normal'}`}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
