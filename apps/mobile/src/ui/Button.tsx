import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';
import { glass } from '../theme/glass';
import { layout } from '../theme/layout';
import { TextVariant } from '../theme/type';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export enum ButtonKind {
  Primary = 'primary',
  Secondary = 'secondary',
  Text = 'text',
}

export interface ButtonProps {
  kind?: ButtonKind;
  label: string;
  icon?: IconName;
  trailingIcon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function Button({
  kind = ButtonKind.Primary,
  label,
  icon,
  trailingIcon,
  onPress,
  disabled = false,
  accessibilityLabel,
}: ButtonProps) {
  const foreground = kind === ButtonKind.Text ? colors.accentText : colors.white;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind !== ButtonKind.Text && styles.filled,
        kind === ButtonKind.Primary && styles.primary,
        kind === ButtonKind.Secondary && styles.secondary,
        kind === ButtonKind.Text && styles.text,
        kind === ButtonKind.Primary && glass.buttonShadow,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={foreground} /> : null}
      <AppText
        variant={kind === ButtonKind.Text ? TextVariant.Body : TextVariant.Headline}
        color={foreground}
        style={kind === ButtonKind.Text ? styles.textLabel : null}
      >
        {label}
      </AppText>
      {trailingIcon ? <Icon name={trailingIcon} size={18} color={foreground} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  filled: {
    borderRadius: layout.buttonHeight / 2,
    height: layout.buttonHeight,
    paddingHorizontal: 20,
  },
  primary: {
    backgroundColor: colors.accent,
  },
  secondary: {
    backgroundColor: colors.fillControl,
  },
  text: {
    minHeight: 44,
  },
  textLabel: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.4,
  },
});
