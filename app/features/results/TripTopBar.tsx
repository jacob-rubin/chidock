import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OriginKind, type JourneyRequest } from '@/lib/journey/journey';
import { useCommute } from '@/lib/storage/commutesStore';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';

export interface TripTopBarProps {
  request: JourneyRequest;
  onBack: () => void;
}

/** "My location → Work", or "Home → Work · saved commute" for a commute. */
export function TripTopBar({ request, onBack }: TripTopBarProps) {
  const insets = useSafeAreaInsets();
  const commute = useCommute(request.commuteId ?? '');
  const commuteName = request.origin.kind === OriginKind.Commute ? commute?.name : undefined;

  return (
    <View
      className="flex-row gap-[10px] px-[16px]"
      style={{ paddingTop: insets.top + 4 }}
      pointerEvents="box-none"
    >
      <IconButton icon={IconName.Back} size={50} accessibilityLabel="Back" onPress={onBack} />
      <GlassSurface
        radius={layout.topBarHeight / 2}
        style={{ flex: 1, height: layout.topBarHeight, justifyContent: 'center' }}
      >
        <View className="flex-row items-center gap-[8px] px-[18px]">
          {commuteName ? (
            <>
              <AppText numberOfLines={1} className="shrink font-semibold">
                {commuteName}
              </AppText>
              <AppText color={colors.textSecondary} numberOfLines={1} className="shrink">
                · saved commute
              </AppText>
            </>
          ) : (
            <>
              <AppText color={colors.textSecondary} numberOfLines={1} className="shrink">
                {request.origin.label}
              </AppText>
              <Icon name={IconName.ArrowRight} size={14} color={colors.textSecondary} />
              <AppText numberOfLines={1} className="shrink font-semibold">
                {request.destination.label}
              </AppText>
            </>
          )}
        </View>
      </GlassSurface>
    </View>
  );
}
