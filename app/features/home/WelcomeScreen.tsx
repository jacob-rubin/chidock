import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocationPermission } from '@/lib/location/permission';
import { useSettings } from '@/lib/storage/settingsStore';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

const APP_TILE_SIZE = 72;
const FEATURE_ICON_SIZE = 36;

interface Feature {
  icon: IconName;
  iconColor: string;
  background: string;
  bold: string;
  rest: string;
}

const features: readonly Feature[] = [
  {
    icon: IconName.Bike,
    iconColor: colors.accentText,
    background: 'rgba(26,115,232,0.2)',
    bold: 'The nearest station with bikes',
    rest: ', skipping empty or offline ones',
  },
  {
    icon: IconName.Dock,
    iconColor: colors.dropoffText,
    background: 'rgba(194,65,12,0.2)',
    bold: 'An open dock',
    rest: " near where you're going",
  },
  {
    icon: IconName.Star,
    iconColor: colors.textPrimary,
    background: colors.fillControl,
    bold: 'One tap',
    rest: ' for the commutes you save',
  },
];

export function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const markWelcomeSeen = useSettings((state) => state.markWelcomeSeen);
  const { request } = useLocationPermission();

  const startWithLocation = async () => {
    markWelcomeSeen();
    await request();
    router.back();
  };

  const enterAddress = () => {
    markWelcomeSeen();
    router.replace('/plan');
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + layout.panelInset }]}>
      <GlassSurface radius={layout.panelRadius}>
        <View style={styles.card}>
          <View style={[styles.appTile, styles.center]}>
            <Icon name={IconName.Bike} size={40} color={colors.white} />
          </View>
          <AppText accessibilityRole="header" style={styles.title}>
            ChiDock
          </AppText>
          <AppText
            variant={TextVariant.BodySmall}
            color={colors.textSecondary}
            style={styles.tagline}
          >
            Find bikes and open docks across Chicago.
          </AppText>
          <View style={styles.features}>
            {features.map((feature) => (
              <View key={feature.bold} style={styles.feature}>
                <View
                  style={[
                    styles.featureIcon,
                    styles.center,
                    { backgroundColor: feature.background },
                  ]}
                >
                  <Icon name={feature.icon} size={18} color={feature.iconColor} />
                </View>
                <AppText variant={TextVariant.BodySmall} style={styles.featureText}>
                  <AppText variant={TextVariant.BodySmall} style={styles.bold}>
                    {feature.bold}
                  </AppText>
                  {feature.rest}
                </AppText>
              </View>
            ))}
          </View>
          <Button
            label="Use my location"
            icon={IconName.Locate}
            onPress={() => void startWithLocation()}
          />
          <Button
            kind={ButtonKind.Text}
            label="Enter a starting address instead"
            onPress={enterAddress}
          />
          <AppText variant={TextVariant.Caption} style={styles.caption}>
            Your location is only used to find stations. It&apos;s never stored or logged.
          </AppText>
        </View>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
  },
  card: {
    alignItems: 'stretch',
    gap: 12,
    paddingBottom: 20,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  appTile: {
    alignSelf: 'center',
    backgroundColor: colors.accent,
    borderRadius: 20,
    height: APP_TILE_SIZE,
    width: APP_TILE_SIZE,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  tagline: {
    lineHeight: 21,
    textAlign: 'center',
  },
  features: {
    gap: 14,
    marginBottom: 8,
    marginTop: 4,
  },
  feature: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  featureIcon: {
    borderRadius: FEATURE_ICON_SIZE / 2,
    height: FEATURE_ICON_SIZE,
    width: FEATURE_ICON_SIZE,
  },
  featureText: {
    flex: 1,
    lineHeight: 20,
  },
  bold: {
    fontWeight: '700',
  },
  caption: {
    lineHeight: 17,
    textAlign: 'center',
  },
});
