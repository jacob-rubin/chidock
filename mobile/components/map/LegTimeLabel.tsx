import { colors } from '@/lib/theme/colors';
import type { IconName } from '@/components/ui/Icon';
import { CountPill } from './CountPill';

export interface LegTimeLabelProps {
  text: string;
  icon?: IconName;
  color?: string;
}

export function LegTimeLabel({ text, icon, color = colors.textPrimary }: LegTimeLabelProps) {
  return <CountPill text={text} icon={icon} color={color} />;
}
