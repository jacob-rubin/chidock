import { Pressable } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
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

const kindClass: Record<ButtonKind, string> = {
  [ButtonKind.Primary]: 'h-[54px] rounded-[27px] bg-accent px-[20px]',
  [ButtonKind.Secondary]: 'h-[54px] rounded-[27px] bg-fillControl px-[20px]',
  [ButtonKind.Text]: 'min-h-[44px]',
};

const kindForeground: Record<ButtonKind, string> = {
  [ButtonKind.Primary]: colors.white,
  [ButtonKind.Secondary]: colors.white,
  [ButtonKind.Text]: colors.accentText,
};

const kindVariant: Record<ButtonKind, TextVariant> = {
  [ButtonKind.Primary]: TextVariant.Headline,
  [ButtonKind.Secondary]: TextVariant.Headline,
  [ButtonKind.Text]: TextVariant.Body,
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
  const foreground = kindForeground[kind];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`flex-row items-center justify-center gap-[8px] ${kindClass[kind]} ${
        disabled ? 'opacity-40' : 'active:opacity-80'
      }`}
      style={kind === ButtonKind.Primary ? glass.buttonShadow : undefined}
    >
      {icon ? <Icon name={icon} size={18} color={foreground} /> : null}
      <AppText
        variant={kindVariant[kind]}
        color={foreground}
        className={kind === ButtonKind.Text ? 'font-semibold' : undefined}
      >
        {label}
      </AppText>
      {trailingIcon ? <Icon name={trailingIcon} size={18} color={foreground} /> : null}
    </Pressable>
  );
}
