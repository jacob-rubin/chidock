import { Text, type TextProps } from 'react-native';
import { TextVariant, textClass } from '@/lib/theme/type';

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
  className,
  ...props
}: AppTextProps) {
  const content =
    variant === TextVariant.Overline && typeof children === 'string'
      ? children.toUpperCase()
      : children;

  return (
    <Text
      {...props}
      className={`text-textPrimary ${textClass[variant]} ${className ?? ''}`}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[color ? { color } : null, style]}
    >
      {content}
    </Text>
  );
}
