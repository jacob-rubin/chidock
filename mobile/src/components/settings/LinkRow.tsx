import { Button } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import type { IconName } from '@/components/ui/Icon';
import { symbols } from '@/components/ui/symbols';
import { colors } from '@/theme/colors';

export interface LinkRowProps {
  label: string;
  icon: IconName;
  onPress: () => void;
}

export function LinkRow({ label, icon, onPress }: LinkRowProps) {
  return (
    <Button
      label={label}
      systemImage={symbols[icon]}
      onPress={onPress}
      modifiers={[foregroundStyle(colors.accentText)]}
    />
  );
}
