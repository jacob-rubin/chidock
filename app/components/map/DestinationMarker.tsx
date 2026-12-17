import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { glass } from '@/lib/theme/glass';
import { Icon, type IconName } from '@/components/ui/Icon';

export interface DestinationMarkerProps {
  icon?: IconName;
}

const SIZE = 32;

export function DestinationMarker({ icon }: DestinationMarkerProps) {
  return (
    <View testID="destination-marker" style={[styles.circle, glass.buttonShadow]}>
      {icon ? <Icon name={icon} size={15} color={colors.ink} strokeWidth={2.6} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    backgroundColor: colors.textPrimary,
    borderColor: colors.inkRaised,
    borderRadius: SIZE / 2,
    borderWidth: 3,
    height: SIZE,
    justifyContent: 'center',
    width: SIZE,
  },
});
