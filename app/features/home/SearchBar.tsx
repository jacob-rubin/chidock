import { Pressable } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

export interface SearchBarProps {
  onPress: () => void;
}

export function SearchBar({ onPress }: SearchBarProps) {
  return (
    <GlassSurface
      radius={layout.searchBarHeight / 2}
      style={{ flex: 1, height: layout.searchBarHeight }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Where to?"
        onPress={onPress}
        className="flex-1 flex-row items-center gap-[10px] px-[20px] active:opacity-70"
      >
        <Icon name={IconName.Search} color={colors.textSecondary} />
        <AppText color={colors.textSecondary} className="text-[17px]">
          Where to?
        </AppText>
      </Pressable>
    </GlassSurface>
  );
}
