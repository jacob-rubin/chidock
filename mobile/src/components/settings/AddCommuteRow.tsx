import { Button } from '@expo/ui/swift-ui';
import { disabled as disabledModifier, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/theme/colors';

export interface AddCommuteRowProps {
  disabled: boolean;
  onPress: () => void;
}

export function AddCommuteRow({ disabled, onPress }: AddCommuteRowProps) {
  return (
    <Button
      label="Add commute"
      systemImage="plus"
      onPress={onPress}
      modifiers={[foregroundStyle(colors.accentText), disabledModifier(disabled)]}
    />
  );
}
