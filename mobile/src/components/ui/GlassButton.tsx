import { Button, HStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel as accessibilityLabelModifier,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  frame,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import type { ReactNode } from 'react';
import { GlassSurface } from './GlassSurface';
import { SwiftUIHost } from './SwiftUIHost';

export interface GlassButtonProps {
  height: number;
  /** Omit it to fit the content; 'fill' takes the free space in a row. */
  width?: number | 'fill';
  paddingLeading?: number;
  paddingTrailing?: number;
  spacing?: number;
  accessibilityLabel: string;
  disabled?: boolean;
  selected?: boolean;
  onPress: () => void;
  /** SwiftUI views. */
  children: ReactNode;
}

/** A floating control: a SwiftUI button on its own piece of glass. */
export function GlassButton({
  height,
  width,
  paddingLeading = 0,
  paddingTrailing = 0,
  spacing = 8,
  accessibilityLabel,
  disabled = false,
  selected = false,
  onPress,
  children,
}: GlassButtonProps) {
  const fills = width === 'fill';
  const fixedWidth = typeof width === 'number' ? width : undefined;

  return (
    <GlassSurface
      radius={height / 2}
      interactive={!disabled}
      className={fills ? 'flex-1' : undefined}
    >
      <SwiftUIHost
        matchContents={{ horizontal: width === undefined }}
        style={{ height, width: fixedWidth }}
      >
        <Button
          onPress={onPress}
          modifiers={[
            buttonStyle('plain'),
            disabledModifier(disabled),
            accessibilityLabelModifier(accessibilityLabel),
            ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
          ]}
        >
          <HStack
            spacing={spacing}
            modifiers={[
              padding({ leading: paddingLeading, trailing: paddingTrailing }),
              frame({ height, width: fixedWidth }),
              ...(fills ? [frame({ maxWidth: Infinity, alignment: 'leading' })] : []),
              contentShape(shapes.capsule()),
            ]}
          >
            {children}
          </HStack>
        </Button>
      </SwiftUIHost>
    </GlassSurface>
  );
}
