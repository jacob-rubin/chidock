import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, type IconProps } from '@/components/ui/Icon';

export const COUNT_PILL_HEIGHT = 32;

export interface CountPillProps {
  text: string;
  color: string;
  icon?: IconProps['name'];
}

/** The glass pill used for station counts and leg times on the map. */
export function CountPill({ text, color, icon }: CountPillProps) {
  return (
    <GlassSurface radius={COUNT_PILL_HEIGHT / 2}>
      <View className="h-[32px] flex-row items-center gap-[5px] px-[12px]">
        {icon ? <Icon name={icon} size={16} color={color} /> : null}
        <AppText color={color} className="text-[15px] font-bold" numberOfLines={1}>
          {text}
        </AppText>
      </View>
    </GlassSurface>
  );
}
