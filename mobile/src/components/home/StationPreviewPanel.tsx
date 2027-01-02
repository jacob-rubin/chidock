import { View } from 'react-native';
import type { Station } from '@/services/api/types';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';
import { PanelIconButton } from '@/components/ui/PanelIconButton';

export interface StationPreviewPanelProps {
  station: Station;
  onClose: () => void;
}

function CountCell({ count, label, color }: { count: number; label: string; color: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${count} ${label}`}
      className="flex-1 items-center gap-[4px]"
    >
      <AppText variant={TextVariant.Count} color={color}>
        {count}
      </AppText>
      <AppText variant={TextVariant.Caption}>{label}</AppText>
    </View>
  );
}

export function StationPreviewPanel({ station, onClose }: StationPreviewPanelProps) {
  const classic = station.bikes - station.ebikes;
  const dockLabel = station.docks === 1 ? 'open dock' : 'open docks';

  return (
    <Panel>
      <View className="flex-row items-start gap-[12px] px-[6px] pt-[10px]">
        <AppText
          variant={TextVariant.Headline}
          accessibilityRole="header"
          className="flex-1"
          numberOfLines={2}
        >
          {station.name}
        </AppText>
        <PanelIconButton icon={IconName.Close} accessibilityLabel="Close" onPress={onClose} />
      </View>
      <View className="flex-row px-[6px] pb-[6px] pt-[4px]">
        <CountCell count={classic} label="classic" color={colors.accentText} />
        <CountCell count={station.ebikes} label="e-bike" color={colors.accentText} />
        <CountCell count={station.docks} label={dockLabel} color={colors.dropoffText} />
      </View>
    </Panel>
  );
}
