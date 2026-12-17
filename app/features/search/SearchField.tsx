import { Pressable, StyleSheet, TextInput } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { TextVariant, textStyles } from '@/lib/theme/type';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
}

export function SearchField({ value, onChangeText }: SearchFieldProps) {
  return (
    <GlassSurface radius={layout.searchBarHeight / 2} style={styles.surface}>
      <Icon name={IconName.Search} color={colors.textSecondary} />
      <TextInput
        accessibilityLabel="Search for a place"
        autoFocus
        autoCorrect={false}
        keyboardAppearance="dark"
        placeholder="Where to?"
        placeholderTextColor={colors.textSecondary}
        returnKeyType="search"
        selectionColor={colors.accent}
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear"
          hitSlop={8}
          onPress={() => onChangeText('')}
          style={styles.clear}
        >
          <Icon name={IconName.Close} size={12} color={colors.mapBase} strokeWidth={3} />
        </Pressable>
      ) : null}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    height: layout.searchBarHeight,
    paddingLeft: 20,
    paddingRight: 16,
  },
  input: {
    ...textStyles[TextVariant.Body],
    color: colors.textPrimary,
    flex: 1,
    fontSize: 17,
    height: '100%',
  },
  clear: {
    alignItems: 'center',
    backgroundColor: colors.textTertiary,
    borderRadius: 10,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
});
