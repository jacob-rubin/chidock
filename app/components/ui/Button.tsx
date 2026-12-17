import { Pressable, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
import { layout } from '@/lib/theme/layout';
import { TextVariant } from '@/lib/theme/type';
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

interface ButtonKindStyle {
  foreground: string;
  variant: TextVariant;
  style: readonly ViewStyle[];
  labelStyle?: TextStyle;
}

const kindStyles: Record<ButtonKind, ButtonKindStyle> = {
  [ButtonKind.Primary]: {
    foreground: colors.white,
    variant: TextVariant.Headline,
    style: [styles.filled, styles.primary, glass.buttonShadow],
  },
  [ButtonKind.Secondary]: {
    foreground: colors.white,
    variant: TextVariant.Headline,
    style: [styles.filled, styles.secondary],
  },
  [ButtonKind.Text]: {
    foreground: colors.accentText,
    variant: TextVariant.Body,
    style: [styles.text],
    labelStyle: styles.textLabel,
  },
};

export function Button({
  kind = ButtonKind.Primary,
  label,
  icon,
  trailingIcon,
  onPress,
  disabled = false,
  accessibilityLabel,
}: ButtonProps) {
  const { foreground, variant, style: kindStyle, labelStyle } = kindStyles[kind];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        ...kindStyle,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={foreground} /> : null}
      <AppText variant={variant} color={foreground} style={labelStyle ?? null}>
        {label}
      </AppText>
      {trailingIcon ? <Icon name={trailingIcon} size={18} color={foreground} /> : null}
    </Pressable>
  );
}
