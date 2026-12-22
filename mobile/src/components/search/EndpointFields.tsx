import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { TextField } from '@/components/ui/TextField';
import { PlanField } from '@/types/planTypes';

const fieldStyles: Record<
  PlanField,
  { label: string; placeholder: string; markerClassName: string }
> = {
  [PlanField.From]: {
    label: 'From',
    placeholder: 'Starting address',
    markerClassName: 'rounded-[6px] border-[2.5px] border-accent',
  },
  [PlanField.To]: {
    label: 'To',
    placeholder: 'Where to?',
    markerClassName: 'rounded-[2px] bg-textPrimary',
  },
};

export interface EndpointFieldsProps {
  values: Record<PlanField, string>;
  focused: PlanField | null;
  onChangeText: (field: PlanField, text: string) => void;
  onFocus: (field: PlanField) => void;
  onBlur: (field: PlanField) => void;
}

export function EndpointFields({
  values,
  focused,
  onChangeText,
  onFocus,
  onBlur,
}: EndpointFieldsProps) {
  return (
    <View className="rounded-[24px] bg-fillCard py-[4px]">
      {[PlanField.From, PlanField.To].map((field, index) => {
        const { label, placeholder, markerClassName } = fieldStyles[field];
        return (
          <View key={field}>
            {index > 0 ? (
              <View
                className="ml-[92px] bg-separator"
                style={{ height: StyleSheet.hairlineWidth }}
              />
            ) : null}
            <View className="min-h-[54px] flex-row items-center gap-[12px] px-[16px]">
              <View className={`h-[12px] w-[12px] ${markerClassName}`} />
              <AppText color={colors.textSecondary} className="w-[40px]">
                {label}
              </AppText>
              <View
                className={`flex-1 border-b-[2px] ${
                  focused === field ? 'border-b-accent' : 'border-b-transparent'
                }`}
              >
                <TextField
                  accessibilityLabel={label}
                  height={42}
                  placeholder={placeholder}
                  returnKey="search"
                  value={values[field]}
                  onChangeText={(text) => onChangeText(field, text)}
                  onFocus={() => onFocus(field)}
                  onBlur={() => onBlur(field)}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}
