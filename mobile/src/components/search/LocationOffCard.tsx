import { Linking, View } from 'react-native';
import { LocationPermission } from '@/types/locationPermission';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind, ButtonSize } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icon';

export interface LocationOffCardProps {
  permission: LocationPermission.Denied | LocationPermission.Undetermined;
  onRequest: () => void;
}

export function LocationOffCard({ permission, onRequest }: LocationOffCardProps) {
  // iOS asks only once; after a denial only Settings can turn location on.
  const link =
    permission === LocationPermission.Denied
      ? { label: 'Turn on in Settings', onPress: () => void Linking.openSettings() }
      : { label: 'Turn on location', onPress: onRequest };

  return (
    <Card className="flex-row gap-[12px]">
      <Icon name={IconName.LocationOff} size={20} color={colors.textSecondary} />
      <View className="flex-1 gap-[4px]">
        <AppText variant={TextVariant.BodySmall}>
          <AppText variant={TextVariant.BodySmall} className="font-bold">
            Location is off.
          </AppText>{' '}
          Tell us where you&apos;re starting and we&apos;ll find bikes near there.
        </AppText>
        <View className="flex-row">
          <Button
            kind={ButtonKind.Text}
            size={ButtonSize.Compact}
            label={link.label}
            onPress={link.onPress}
          />
        </View>
      </View>
    </Card>
  );
}
