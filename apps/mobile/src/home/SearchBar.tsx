import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';
import { layout } from '../theme/layout';
import { AppText } from '../ui/AppText';
import { GlassSurface } from '../ui/GlassSurface';
import { Icon, IconName } from '../ui/Icon';

export interface SearchBarProps {
  onPress: () => void;
}

export function SearchBar({ onPress }: SearchBarProps) {
  return (
    <GlassSurface radius={layout.searchBarHeight / 2} style={styles.surface}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Where to?"
        onPress={onPress}
        style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
      >
        <Icon name={IconName.Search} color={colors.textSecondary} />
        <AppText color={colors.textSecondary} style={styles.placeholder}>
          Where to?
        </AppText>
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    flex: 1,
    height: layout.searchBarHeight,
  },
  bar: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
  },
  placeholder: {
    fontSize: 17,
  },
  pressed: {
    opacity: 0.7,
  },
});
