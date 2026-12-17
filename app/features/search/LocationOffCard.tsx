import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { LocationPermission } from '@/lib/location/permission';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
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
    <Card style={styles.card}>
      <Icon name={IconName.LocationOff} size={20} color={colors.textSecondary} />
      <View style={styles.text}>
        <AppText variant={TextVariant.BodySmall}>
          <AppText variant={TextVariant.BodySmall} style={styles.bold}>
            Location is off.
          </AppText>{' '}
          Tell us where you&apos;re starting and we&apos;ll find bikes near there.
        </AppText>
        <Pressable accessibilityRole="link" onPress={link.onPress} hitSlop={8}>
          <AppText variant={TextVariant.BodySmall} color={colors.accentText} style={styles.bold}>
            {link.label}
          </AppText>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 12,
  },
  text: {
    flex: 1,
    gap: 4,
  },
  bold: {
    fontWeight: '700',
  },
});
