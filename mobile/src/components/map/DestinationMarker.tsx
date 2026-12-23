import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { glass } from '@/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';

export function DestinationMarker() {
  return (
    <View
      testID="destination-marker"
      className="h-[32px] w-[32px] items-center justify-center rounded-full border-[3px] border-inkRaised bg-textPrimary"
      style={glass.buttonShadow}
    >
      <Icon name={IconName.Pin} size={15} color={colors.ink} strokeWidth={2.6} />
    </View>
  );
}
