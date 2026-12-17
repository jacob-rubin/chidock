import { router } from 'expo-router';
import { View } from 'react-native';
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
    <View
      className="flex-1 justify-end px-[12px]"
      style={{ paddingBottom: insets.bottom + layout.panelInset }}
    >
      <GlassSurface radius={layout.panelRadius}>
        <View className="items-stretch gap-[12px] px-[24px] pb-[20px] pt-[32px]">
          <View className="h-[72px] w-[72px] items-center justify-center self-center rounded-[20px] bg-accent">
            <Icon name={IconName.Bike} size={40} color={colors.white} />
          </View>
          <AppText
            accessibilityRole="header"
            className="text-center text-[28px] font-bold tracking-[-0.5px]"
          >
            ChiDock
          </AppText>
          <AppText
            variant={TextVariant.BodySmall}
            color={colors.textSecondary}
            className="text-center leading-[21px]"
          >
            Find bikes and open docks across Chicago.
          </AppText>
          <View className="mb-[8px] mt-[4px] gap-[14px]">
            {features.map((feature) => (
              <View key={feature.bold} className="flex-row items-center gap-[12px]">
                <View
                  className="h-[36px] w-[36px] items-center justify-center rounded-[18px]"
                  style={{ backgroundColor: feature.background }}
                >
                  <Icon name={feature.icon} size={18} color={feature.iconColor} />
                </View>
                <AppText variant={TextVariant.BodySmall} className="flex-1 leading-[20px]">
                  <AppText variant={TextVariant.BodySmall} className="font-bold">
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
          <AppText variant={TextVariant.Caption} className="text-center leading-[17px]">
            Your location is only used to find stations. It&apos;s never stored or logged.
          </AppText>
        </View>
      </GlassSurface>
    </View>
  );
}
