import { Pressable, StyleSheet } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { GlassSurface } from './GlassSurface';
import { Icon, type IconName } from './Icon';

export interface IconButtonProps {
  icon: IconName;
  size?: 50 | 54;
  onPress: () => void;
  accessibilityLabel: string;
}

export function IconButton({ icon, size = 54, onPress, accessibilityLabel }: IconButtonProps) {
  return (
    <GlassSurface radius={size / 2} style={{ width: size, height: size }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Icon name={icon} color={colors.textPrimary} />
      </Pressable>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
