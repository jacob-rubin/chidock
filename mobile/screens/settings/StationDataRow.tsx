import { View } from 'react-native';
import { useSnapshotAge } from '@/lib/api/snapshotStatus';
import { formatAge } from '@/lib/format';
import { colors } from '@/lib/theme/colors';
import { AppText } from '@/components/ui/AppText';
import { Icon, IconName } from '@/components/ui/Icon';

export function StationDataRow() {
  const age = useSnapshotAge();

  return (
    <View className="min-h-[54px] flex-row items-center gap-[12px] px-[16px]">
      <Icon name={IconName.Clock} size={20} color={colors.textSecondary} />
      <AppText className="flex-1 !text-[17px]">Refreshed every minute</AppText>
      <AppText color={colors.textSecondary} className="!text-[15px]">
        {age ? formatAge(age.ageSeconds) : '—'}
      </AppText>
    </View>
  );
}
