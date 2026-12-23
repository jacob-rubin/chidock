import { Image } from '@expo/ui/swift-ui';
import { background, font, frame, shapes } from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/theme/colors';
import type { IconName } from './Icon';
import { symbols } from './symbols';

export interface RoundSymbolProps {
  icon: IconName;
  color: string;
  size: number;
}

/** A white symbol on a colored circle, inside SwiftUI controls. */
export function RoundSymbol({ icon, color, size }: RoundSymbolProps) {
  return (
    <Image
      systemName={symbols[icon]}
      color={colors.white}
      modifiers={[
        font({ size: size / 2, weight: 'semibold' }),
        frame({ width: size, height: size }),
        background(color, shapes.circle()),
      ]}
    />
  );
}
