import { Pressable, TextInput } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
}

export function SearchField({ value, onChangeText }: SearchFieldProps) {
  return (
    <GlassSurface
      radius={layout.searchBarHeight / 2}
      className="h-[54px] flex-1 flex-row items-center gap-[10px] pl-[20px] pr-[16px]"
    >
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
        className="h-full flex-1 font-normal text-[17px] text-textPrimary"
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear"
          hitSlop={8}
          onPress={() => onChangeText('')}
          className="h-[20px] w-[20px] items-center justify-center rounded-[10px] bg-textTertiary"
        >
          <Icon name={IconName.Close} size={12} color={colors.mapBase} strokeWidth={3} />
        </Pressable>
      ) : null}
    </GlassSurface>
  );
}
