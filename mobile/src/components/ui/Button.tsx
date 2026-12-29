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
  lineLimit,
  minimumScaleFactor,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/theme/colors';
import { useInsideGlass } from './GlassSurface';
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
  singleLine?: boolean;
  icon?: IconName;
  trailingIcon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

type SwiftUIButtonStyle = Parameters<typeof buttonStyle>[0];

const kindStyles: Record<
  ButtonKind,
  { style: SwiftUIButtonStyle; insideGlass?: SwiftUIButtonStyle; tint?: string }
> = {
  [ButtonKind.Primary]: {
    style: 'glassProminent',
    insideGlass: 'borderedProminent',
    tint: colors.accent,
  },
  // Without a tint, bordered buttons turn the system blue.
  [ButtonKind.Secondary]: { style: 'glass', insideGlass: 'bordered', tint: colors.textPrimary },
  [ButtonKind.Text]: { style: 'borderless', tint: colors.accentText },
  [ButtonKind.Destructive]: { style: 'borderless', tint: colors.danger },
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
  singleLine = false,
  icon,
  trailingIcon,
  onPress,
  disabled = false,
  accessibilityLabel,
}: ButtonProps) {
  const kindStyle = kindStyles[kind];
  const insideGlass = useInsideGlass();
  const style = insideGlass ? (kindStyle.insideGlass ?? kindStyle.style) : kindStyle.style;
  const { control, textStyle, borderlessHeight } = sizeStyles[size];
  const labelFont = font({ textStyle, weight: 'semibold' });
  const labelModifiers = singleLine
    ? [labelFont, lineLimit(1), minimumScaleFactor(0.75)]
    : [labelFont];
  const borderless = style === 'borderless';

  return (
    <SwiftUIHost
      matchContents={fill ? { vertical: true } : true}
      style={fill ? undefined : { alignSelf: 'center' }}
    >
      <SwiftUIButton
        onPress={onPress}
        modifiers={[
          buttonStyle(style),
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
          <Text modifiers={labelModifiers}>{label}</Text>
          {trailingIcon ? (
            <Image systemName={symbols[trailingIcon]} modifiers={[labelFont]} />
          ) : null}
        </HStack>
      </SwiftUIButton>
    </SwiftUIHost>
  );
}
