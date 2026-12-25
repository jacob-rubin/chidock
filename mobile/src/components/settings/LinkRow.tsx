import { Button } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import type { ComponentProps } from 'react';
import { colors } from '@/theme/colors';

export interface LinkRowProps {
  label: string;
  systemImage: ComponentProps<typeof Button>['systemImage'];
  onPress: () => void;
}

export function LinkRow({ label, systemImage, onPress }: LinkRowProps) {
  return (
    <Button
      label={label}
      systemImage={systemImage}
      onPress={onPress}
      modifiers={[foregroundStyle(colors.accentText)]}
    />
  );
}
