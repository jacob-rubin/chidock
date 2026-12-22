import { Image } from '@expo/ui/swift-ui';
import { background, font, frame, shapes } from '@expo/ui/swift-ui/modifiers';
import { symbols } from '@/components/ui/symbols';
import { colors } from '@/theme/colors';
import type { CommuteIcon } from '@/types/commuteTypes';
import { commuteIconStyles } from './iconStyles';

export interface CommuteSymbolProps {
  icon: CommuteIcon;
  size: number;
}

/** The round Home, Work, or place icon inside SwiftUI controls. */
export function CommuteSymbol({ icon, size }: CommuteSymbolProps) {
  const { icon: name, color } = commuteIconStyles[icon];
  return (
    <Image
      systemName={symbols[name]}
      color={colors.white}
      modifiers={[
        font({ size: size / 2, weight: 'semibold' }),
        frame({ width: size, height: size }),
        background(color, shapes.circle()),
      ]}
    />
  );
}
