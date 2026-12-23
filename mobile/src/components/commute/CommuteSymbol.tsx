import { IconName } from '@/components/ui/Icon';
import { RoundSymbol } from '@/components/ui/RoundSymbol';
import { colors } from '@/theme/colors';

export function CommuteSymbol({ size }: { size: number }) {
  return <RoundSymbol icon={IconName.Pin} color={colors.fillControl} size={size} />;
}
