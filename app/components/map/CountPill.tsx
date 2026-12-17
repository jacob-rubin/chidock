import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, type IconName } from '@/components/ui/Icon';

export const COUNT_PILL_HEIGHT = 32;

export interface CountPillProps {
  text: string;
  color: string;
  icon?: IconName;
}

/** The glass pill used for station counts and leg times on the map. */
export function CountPill({ text, color, icon }: CountPillProps) {
  return (
    <GlassSurface radius={COUNT_PILL_HEIGHT / 2}>
      <View style={styles.pill}>
        {icon ? <Icon name={icon} size={16} color={color} /> : null}
        <AppText color={color} style={styles.text} numberOfLines={1}>
          {text}
        </AppText>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    height: COUNT_PILL_HEIGHT,
    paddingHorizontal: 12,
  },
  text: {
    fontSize: 15,
    fontWeight: '700',
  },
});
