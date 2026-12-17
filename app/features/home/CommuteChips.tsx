import { Pressable, StyleSheet, View } from 'react-native';
import { commuteIconStyles } from '@/features/settings/CommuteRow';
import { commuteIcon, MAX_COMMUTES } from '@/lib/storage/commuteRules';
import type { Commute } from '@/lib/storage/types';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';

const ICON_SIZE = 24;

export interface CommuteChipsProps {
  commutes: readonly Commute[];
  onOpen: (commute: Commute) => void;
  onAdd: () => void;
}

export function CommuteChips({ commutes, onOpen, onAdd }: CommuteChipsProps) {
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {commutes.map((commute) => {
        const { icon, background } = commuteIconStyles[commuteIcon(commute.origin.label)];
        return (
          <GlassSurface key={commute.id} radius={layout.chipHeight / 2}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={commute.name}
              onPress={() => onOpen(commute)}
              style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            >
              <View style={[styles.icon, { backgroundColor: background }]}>
                <Icon name={icon} size={14} color={colors.white} strokeWidth={2.6} />
              </View>
              <AppText style={styles.label} numberOfLines={1}>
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
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
          >
            <Icon name={IconName.Plus} size={20} />
          </Pressable>
        </GlassSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    height: layout.chipHeight,
    paddingLeft: 8,
    paddingRight: 14,
  },
  icon: {
    alignItems: 'center',
    borderRadius: ICON_SIZE / 2,
    height: ICON_SIZE,
    justifyContent: 'center',
    width: ICON_SIZE,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    maxWidth: 220,
  },
  add: {
    alignItems: 'center',
    height: layout.chipHeight,
    justifyContent: 'center',
    width: layout.chipHeight,
  },
  pressed: {
    opacity: 0.7,
  },
});
