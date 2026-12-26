import { colors } from '@/theme/colors';
import type { IconProps } from '@/components/ui/Icon';
import { CountPill } from './CountPill';

export interface LegTimeLabelProps {
  text: string;
  icon?: IconProps['name'];
  color?: string;
}

export function LegTimeLabel({ text, icon, color = colors.textPrimary }: LegTimeLabelProps) {
  return <CountPill text={text} icon={icon} color={color} />;
}
