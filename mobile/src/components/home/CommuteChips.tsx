import { Image, Text } from '@expo/ui/swift-ui';
import { font, foregroundStyle, frame, lineLimit } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { CommuteSymbol } from '@/components/commute/CommuteSymbol';
import { GlassButton } from '@/components/ui/GlassButton';
import { commuteIcon } from '@/utils/commutes/commuteName';
import { MAX_COMMUTES } from '@/constants/commuteLimits';
import type { Commute } from '@/types/commuteTypes';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';

export interface CommuteChipsProps {
  commutes: readonly Commute[];
  onOpen: (commute: Commute) => void;
  onAdd: () => void;
}

export function CommuteChips({ commutes, onOpen, onAdd }: CommuteChipsProps) {
  return (
    <View className="flex-row flex-wrap gap-[8px]" pointerEvents="box-none">
      {commutes.map((commute) => (
        <GlassButton
          key={commute.id}
          height={layout.chipHeight}
          paddingLeading={8}
          paddingTrailing={14}
          accessibilityLabel={commute.name}
          onPress={() => onOpen(commute)}
        >
          <CommuteSymbol icon={commuteIcon(commute.origin.label)} size={24} />
          <Text
            modifiers={[
              font({ textStyle: 'subheadline', weight: 'semibold' }),
              foregroundStyle(colors.textPrimary),
              lineLimit(1),
              frame({ maxWidth: 220, alignment: 'leading' }),
            ]}
          >
            {commute.name}
          </Text>
        </GlassButton>
      ))}
      {commutes.length < MAX_COMMUTES ? (
        <GlassButton
          height={layout.chipHeight}
          width={layout.chipHeight}
          accessibilityLabel="Add commute"
          onPress={onAdd}
        >
          <Image
            systemName="plus"
            color={colors.textPrimary}
            modifiers={[font({ size: 17, weight: 'semibold' })]}
          />
        </GlassButton>
      ) : null}
    </View>
  );
}
