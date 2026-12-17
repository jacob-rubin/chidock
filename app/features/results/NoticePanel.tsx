import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';

const ICON_SIZE = 52;

export interface NoticeAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
}

export interface NoticePanelProps {
  icon: IconName;
  title: string;
  subtitle?: string;
  body?: string;
  primary: NoticeAction;
  secondary?: NoticeAction;
}

/** Walk instead, outside the service area, and no usable station. */
export function NoticePanel({ icon, title, subtitle, body, primary, secondary }: NoticePanelProps) {
  return (
    <Panel>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Icon name={icon} size={24} color={colors.textMuted} />
        </View>
        <View style={styles.headerText}>
          <AppText style={styles.title} accessibilityRole="header">
            {title}
          </AppText>
          {subtitle ? <AppText variant={TextVariant.Secondary}>{subtitle}</AppText> : null}
        </View>
      </View>
      {body ? (
        <AppText variant={TextVariant.BodySmall} color={colors.textMuted} style={styles.body}>
          {body}
        </AppText>
      ) : null}
      <Button label={primary.label} icon={primary.icon} onPress={primary.onPress} />
      {secondary ? (
        <Button kind={ButtonKind.Text} label={secondary.label} onPress={secondary.onPress} />
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 6,
    paddingTop: 10,
  },
  icon: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: ICON_SIZE / 2,
    height: ICON_SIZE,
    justifyContent: 'center',
    width: ICON_SIZE,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  body: {
    lineHeight: 21,
    marginBottom: 4,
    paddingHorizontal: 6,
  },
});
