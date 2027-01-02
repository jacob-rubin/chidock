import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { JourneyRequest } from '@/types/journeyTypes';
import { useSavedPlaceAt } from '@/stores/savedPlacesStore';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';

export interface TripTopBarProps {
  request: JourneyRequest;
  onBack: () => void;
}

/** "My location → Work", using the saved place's custom name when matched. */
export function TripTopBar({ request, onBack }: TripTopBarProps) {
  const insets = useSafeAreaInsets();
  const savedPlace = useSavedPlaceAt(request.destination);
  const destinationLabel = savedPlace?.name ?? request.destination.label;

  return (
    <View
      className="flex-row gap-[10px] px-[16px]"
      style={{ paddingTop: insets.top + 4 }}
      pointerEvents="box-none"
    >
      <IconButton icon={IconName.Back} size={50} accessibilityLabel="Back" onPress={onBack} />
      <GlassSurface radius={layout.topBarHeight / 2} className="h-[50px] flex-1 justify-center">
        <View className="flex-row items-center gap-[8px] px-[18px]">
          <AppText color={colors.textSecondary} numberOfLines={1} className="shrink">
            {request.origin.label}
          </AppText>
          <Icon name={IconName.ArrowRight} size={14} color={colors.textSecondary} />
          <AppText numberOfLines={1} className="shrink font-semibold">
            {destinationLabel}
          </AppText>
        </View>
      </GlassSurface>
    </View>
  );
}
