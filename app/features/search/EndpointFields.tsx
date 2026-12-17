import { StyleSheet, TextInput, View } from 'react-native';
import { ROW_PADDING } from '@/features/settings/SettingsSection';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { TextVariant, textStyles } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';

export enum PlanField {
  From = 'from',
  To = 'to',
}

const MARKER_SIZE = 12;

const fieldStyles: Record<PlanField, { label: string; placeholder: string; marker: object }> = {
  [PlanField.From]: {
    label: 'From',
    placeholder: 'Starting address',
    marker: { borderColor: colors.accent, borderRadius: MARKER_SIZE / 2, borderWidth: 2.5 },
  },
  [PlanField.To]: {
    label: 'To',
    placeholder: 'Where to?',
    marker: { backgroundColor: colors.textPrimary, borderRadius: 2 },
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
    <View style={styles.group}>
      {[PlanField.From, PlanField.To].map((field, index) => {
        const { label, placeholder, marker } = fieldStyles[field];
        return (
          <View key={field}>
            {index > 0 ? <View style={styles.separator} /> : null}
            <View style={styles.row}>
              <View style={[styles.marker, marker]} />
              <AppText color={colors.textSecondary} style={styles.label}>
                {label}
              </AppText>
              <View style={[styles.inputWrap, focused === field && styles.focused]}>
                <TextInput
                  accessibilityLabel={label}
                  autoCorrect={false}
                  keyboardAppearance="dark"
                  placeholder={placeholder}
                  placeholderTextColor={colors.textTertiary}
                  returnKeyType="search"
                  selectionColor={colors.accent}
                  value={values[field]}
                  onChangeText={(text) => onChangeText(field, text)}
                  onFocus={() => onFocus(field)}
                  onBlur={() => onBlur(field)}
                  style={styles.input}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: colors.fillCard,
    borderRadius: layout.cardRadius,
    paddingVertical: 4,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: ROW_PADDING,
  },
  marker: {
    height: MARKER_SIZE,
    width: MARKER_SIZE,
  },
  label: {
    width: 40,
  },
  inputWrap: {
    borderBottomColor: 'transparent',
    borderBottomWidth: 2,
    flex: 1,
  },
  focused: {
    borderBottomColor: colors.accent,
  },
  input: {
    ...textStyles[TextVariant.Body],
    color: colors.textPrimary,
    fontSize: 17,
    height: 42,
  },
  separator: {
    backgroundColor: colors.separator,
    height: StyleSheet.hairlineWidth,
    marginLeft: ROW_PADDING + MARKER_SIZE + 12 + 40 + 12,
  },
});
