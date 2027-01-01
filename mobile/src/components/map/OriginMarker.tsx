import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { glass } from '@/theme/glass';
import { Icon, IconName } from '@/components/ui/Icon';

/** Where a typed-in starting address begins. */
export function OriginMarker() {
  return (
    <View
      testID="origin-marker"
      className="h-[32px] w-[32px] items-center justify-center rounded-full border-[3px] border-white bg-accent"
      style={glass.buttonShadow}
    >
      <Icon name={IconName.Pin} size={15} color={colors.white} strokeWidth={2.6} />
    </View>
  );
}
