import { Text, type TextProps } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant, textStyles } from '@/lib/theme/type';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: string;
}

export function AppText({
  variant = TextVariant.Body,
  color,
  children,
  maxFontSizeMultiplier = 1.3,
  style,
  ...props
}: AppTextProps) {
  const content =
    variant === TextVariant.Overline && typeof children === 'string'
      ? children.toUpperCase()
      : children;

  return (
    <Text
      {...props}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[{ color: colors.textPrimary }, textStyles[variant], color ? { color } : null, style]}
    >
      {content}
    </Text>
  );
}
