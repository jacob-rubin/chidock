import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon, IconName } from '@/components/ui/Icon';
import type { Summary } from './logic';

export function SummaryPill({ title, subtitle, showClock }: Summary) {
  return (
    <GlassSurface radius={22} style={styles.surface}>
      <View accessible style={styles.content}>
        <AppText style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
        <View style={styles.subtitle}>
          {showClock ? <Icon name={IconName.Clock} size={13} color={colors.textSecondary} /> : null}
          <AppText variant={TextVariant.Caption} numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    flexShrink: 1,
  },
  content: {
    gap: 3,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  title: {
    fontWeight: '600',
  },
  subtitle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
});
