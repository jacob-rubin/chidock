import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapBottomCover } from '@/hooks/map/useMapBottomCover';
import { useLocationStore } from '@/stores/locationStore';
import { useSettings } from '@/stores/settingsStore';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

interface Feature {
  icon: IconName;
  iconColor: string;
  backgroundClass: string;
  bold: string;
  rest: string;
}

const features: readonly Feature[] = [
  {
    icon: IconName.Bike,
    iconColor: colors.accentText,
    backgroundClass: 'bg-accent/20',
    bold: 'The nearest station with bikes',
    rest: ', skipping empty or offline ones',
  },
  {
    icon: IconName.Dock,
    iconColor: colors.dropoffText,
    backgroundClass: 'bg-dropoff/20',
    bold: 'An open dock',
    rest: " near where you're going",
  },
  {
    icon: IconName.Star,
    iconColor: colors.textPrimary,
    backgroundClass: 'bg-fillControl',
    bold: 'One tap',
    rest: ' for the commutes you save',
  },
];

export function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const gapBelow = insets.bottom + layout.panelInset;
  const onCardLayout = useMapBottomCover(gapBelow);
  const markWelcomeSeen = useSettings((state) => state.markWelcomeSeen);

  const startWithLocation = async () => {
    markWelcomeSeen();
    await useLocationStore.getState().request();
    router.back();
  };

  const enterAddress = () => {
    markWelcomeSeen();
    // Plan is drawn on the map under this card.
    router.dismissTo('/plan');
  };

  return (
    <View className="flex-1 justify-end px-[12px]" style={{ paddingBottom: gapBelow }}>
      <GlassSurface radius={layout.panelRadius}>
        <View
          onLayout={onCardLayout}
          className="items-stretch gap-[12px] px-[24px] pb-[20px] pt-[32px]"
        >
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
                  className={`h-[36px] w-[36px] items-center justify-center rounded-[18px] ${feature.backgroundClass}`}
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
