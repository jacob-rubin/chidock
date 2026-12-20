import { View } from 'react-native';
import { LOOP } from '@/constants/mapCenter';
import { useNearbyStations } from '@/hooks/queries/useNearbyStations';
import { useCurrentPosition } from '@/stores/locationStore';
import { formatAge } from '@/utils/format';
import { colors } from '@/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';

export function StationDataRow() {
  const position = useCurrentPosition();
  const { data } = useNearbyStations(position ?? LOOP);

  return (
    <View className="min-h-[54px] flex-row items-center gap-[12px] px-[16px]">
      <Icon name={IconName.Clock} size={20} color={colors.textSecondary} />
      <AppText className="flex-1 !text-[17px]">Refreshed every minute</AppText>
      <AppText color={colors.textSecondary} className="!text-[15px]">
        {data ? formatAge(data.snapshot.ageSeconds) : '—'}
      </AppText>
    </View>
  );
}
