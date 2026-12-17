import { View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
import { Icon, type IconName } from '@/components/ui/Icon';

export interface DestinationMarkerProps {
  icon?: IconName;
}

export function DestinationMarker({ icon }: DestinationMarkerProps) {
  return (
    <View
      testID="destination-marker"
      className="h-[32px] w-[32px] items-center justify-center rounded-full border-[3px] border-inkRaised bg-textPrimary"
      style={glass.buttonShadow}
    >
      {icon ? <Icon name={icon} size={15} color={colors.ink} strokeWidth={2.6} /> : null}
    </View>
  );
}
