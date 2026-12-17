import { Pressable, View } from 'react-native';
import { commuteIconStyles } from '@/features/settings/CommuteRow';
import { commuteIcon, MAX_COMMUTES } from '@/lib/storage/commuteRules';
import type { Commute } from '@/lib/storage/types';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

export interface CommuteChipsProps {
  commutes: readonly Commute[];
  onOpen: (commute: Commute) => void;
  onAdd: () => void;
}

export function CommuteChips({ commutes, onOpen, onAdd }: CommuteChipsProps) {
  return (
    <View className="flex-row flex-wrap gap-[8px]" pointerEvents="box-none">
      {commutes.map((commute) => {
        const { icon, background } = commuteIconStyles[commuteIcon(commute.origin.label)];
        return (
          <GlassSurface key={commute.id} radius={layout.chipHeight / 2}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={commute.name}
              onPress={() => onOpen(commute)}
              className="h-[40px] flex-row items-center gap-[8px] pl-[8px] pr-[14px] active:opacity-70"
            >
              <View
                className="h-[24px] w-[24px] items-center justify-center rounded-[12px]"
                style={{ backgroundColor: background }}
              >
                <Icon name={icon} size={14} color={colors.white} strokeWidth={2.6} />
              </View>
              <AppText className="max-w-[220px] text-[15px] font-semibold" numberOfLines={1}>
                {commute.name}
              </AppText>
            </Pressable>
          </GlassSurface>
        );
      })}
      {commutes.length < MAX_COMMUTES ? (
        <GlassSurface radius={layout.chipHeight / 2}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add commute"
            onPress={onAdd}
            className="h-[40px] w-[40px] items-center justify-center active:opacity-70"
          >
            <Icon name={IconName.Plus} size={20} />
          </Pressable>
        </GlassSurface>
      ) : null}
    </View>
  );
}
