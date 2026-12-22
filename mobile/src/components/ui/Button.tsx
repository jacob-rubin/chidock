import { Button as SwiftUIButton, HStack, Image, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel as accessibilityLabelModifier,
  buttonBorderShape,
  buttonStyle,
  contentShape,
  controlSize,
  disabled as disabledModifier,
  font,
  frame,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { colors } from '@/theme/colors';
import type { IconName } from './Icon';
import { SwiftUIHost } from './SwiftUIHost';
import { symbols } from './symbols';

export enum ButtonKind {
  Primary = 'primary',
  Secondary = 'secondary',
  Text = 'text',
  Destructive = 'destructive',
}

export enum ButtonSize {
  Compact = 'compact',
  Large = 'large',
}

export interface ButtonProps {
  kind?: ButtonKind;
  size?: ButtonSize;
  /** Stretches across the parent; large primary buttons do by default. */
  fill?: boolean;
  label: string;
  icon?: IconName;
  trailingIcon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

type SwiftUIButtonStyle = Parameters<typeof buttonStyle>[0];

// The glass styles need iOS 26; earlier versions get the closest bordered style.
const kindStyles: Record<
  ButtonKind,
  { glass: SwiftUIButtonStyle; fallback: SwiftUIButtonStyle; tint?: string }
> = {
  [ButtonKind.Primary]: {
    glass: 'glassProminent',
    fallback: 'borderedProminent',
    tint: colors.accent,
  },
  [ButtonKind.Secondary]: { glass: 'glass', fallback: 'bordered' },
  [ButtonKind.Text]: { glass: 'borderless', fallback: 'borderless', tint: colors.accentText },
  [ButtonKind.Destructive]: { glass: 'borderless', fallback: 'borderless', tint: colors.danger },
};

const sizeStyles: Record<
  ButtonSize,
  {
    control: Parameters<typeof controlSize>[0];
    textStyle: 'headline' | 'subheadline';
    /** Borderless buttons have no padding of their own. */
    borderlessHeight: number;
  }
> = {
  [ButtonSize.Compact]: { control: 'regular', textStyle: 'subheadline', borderlessHeight: 32 },
  [ButtonSize.Large]: { control: 'extraLarge', textStyle: 'headline', borderlessHeight: 44 },
};

export function Button({
  kind = ButtonKind.Primary,
  size = ButtonSize.Large,
  fill = kind === ButtonKind.Primary && size === ButtonSize.Large,
  label,
  icon,
  trailingIcon,
  onPress,
  disabled = false,
  accessibilityLabel,
}: ButtonProps) {
  const kindStyle = kindStyles[kind];
  const { control, textStyle, borderlessHeight } = sizeStyles[size];
  const labelFont = font({ textStyle, weight: 'semibold' });
  const borderless = kindStyle.glass === 'borderless';

  return (
    <SwiftUIHost
      matchContents={fill ? { vertical: true } : true}
      style={fill ? undefined : { alignSelf: 'center' }}
    >
      <SwiftUIButton
        onPress={onPress}
        modifiers={[
          buttonStyle(isGlassEffectAPIAvailable() ? kindStyle.glass : kindStyle.fallback),
          buttonBorderShape('capsule'),
          controlSize(control),
          disabledModifier(disabled),
          accessibilityLabelModifier(accessibilityLabel ?? label),
          ...(kindStyle.tint ? [tint(kindStyle.tint)] : []),
        ]}
      >
        <HStack
          spacing={8}
          modifiers={[
            frame({
              maxWidth: fill ? Infinity : undefined,
              minHeight: borderless ? borderlessHeight : undefined,
            }),
            contentShape(shapes.rectangle()),
          ]}
        >
          {icon ? <Image systemName={symbols[icon]} modifiers={[labelFont]} /> : null}
          <Text modifiers={[labelFont]}>{label}</Text>
          {trailingIcon ? (
            <Image systemName={symbols[trailingIcon]} modifiers={[labelFont]} />
          ) : null}
        </HStack>
      </SwiftUIButton>
    </SwiftUIHost>
  );
}
