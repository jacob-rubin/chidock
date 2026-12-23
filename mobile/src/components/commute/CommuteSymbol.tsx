import { RoundSymbol } from '@/components/ui/RoundSymbol';
import type { CommuteIcon } from '@/types/commuteTypes';
import { commuteIconStyles } from './iconStyles';

export interface CommuteSymbolProps {
  icon: CommuteIcon;
  size: number;
}

/** The round Home, Work, or place icon inside SwiftUI controls. */
export function CommuteSymbol({ icon, size }: CommuteSymbolProps) {
  const { icon: name, color } = commuteIconStyles[icon];
  return <RoundSymbol icon={name} color={color} size={size} />;
}
