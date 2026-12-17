import { View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import type { Summary } from './logic';

export function SummaryPill({ title, subtitle, showClock }: Summary) {
  return (
    <GlassSurface radius={22} style={{ flexShrink: 1 }}>
      <View accessible className="gap-[3px] px-[16px] py-[11px]">
        <AppText className="font-semibold" numberOfLines={1}>
          {title}
        </AppText>
        <View className="flex-row items-center gap-[5px]">
          {showClock ? <Icon name={IconName.Clock} size={13} color={colors.textSecondary} /> : null}
          <AppText variant={TextVariant.Caption} numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>
      </View>
    </GlassSurface>
  );
}
