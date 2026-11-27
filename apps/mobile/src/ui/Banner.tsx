import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { layout } from '../theme/layout';
import { TextVariant } from '../theme/type';
import { AppText } from './AppText';
import { GlassSurface } from './GlassSurface';
import { Icon, IconName } from './Icon';

export enum BannerTone {
  Info = 'info',
  Warning = 'warning',
  Riding = 'riding',
  Dropoff = 'dropoff',
}

export interface BannerProps {
  tone: BannerTone;
  icon: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  actionIcon?: IconName;
  onAction?: () => void;
  linkLabel?: string;
  onLink?: () => void;
}

function BannerAction({
  actionLabel,
  actionIcon,
  onAction,
}: Pick<BannerProps, 'actionLabel' | 'actionIcon' | 'onAction'>) {
  if (actionLabel) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onAction}
        style={({ pressed }) => [styles.pillAction, pressed && styles.pressed]}
      >
        {actionIcon ? <Icon name={actionIcon} size={16} /> : null}
        <AppText
          variant={TextVariant.Secondary}
          color={colors.textPrimary}
          style={styles.actionLabel}
        >
          {actionLabel}
        </AppText>
      </Pressable>
    );
  }

  if (actionIcon) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionIcon}
        onPress={onAction}
        style={({ pressed }) => [styles.roundAction, pressed && styles.pressed]}
      >
        <Icon name={actionIcon} size={20} />
      </Pressable>
    );
  }

  return null;
}

export function Banner({
  tone,
  icon,
  title,
  body,
  actionLabel,
  actionIcon,
  onAction,
  linkLabel,
  onLink,
}: BannerProps) {
  const warning = tone === BannerTone.Warning;
  const iconBackground =
    tone === BannerTone.Riding
      ? colors.riding
      : tone === BannerTone.Dropoff
        ? colors.dropoff
        : warning
          ? colors.warning
          : colors.fillControl;
  const content = (
    <>
      <View style={styles.row}>
        <View style={[styles.iconCircle, { backgroundColor: iconBackground }]}>
          <Icon
            name={warning ? IconName.Warning : icon}
            size={21}
            color={warning ? colors.ink : colors.white}
          />
        </View>
        <View style={styles.copy}>
          <AppText style={styles.title}>{title}</AppText>
          {body ? (
            <AppText variant={TextVariant.Secondary} color={colors.textMuted}>
              {body}
            </AppText>
          ) : null}
        </View>
        <BannerAction actionLabel={actionLabel} actionIcon={actionIcon} onAction={onAction} />
      </View>
      {linkLabel ? (
        <Pressable accessibilityRole="link" onPress={onLink} style={styles.link}>
          <AppText
            variant={TextVariant.Secondary}
            color={colors.accentText}
            style={styles.actionLabel}
          >
            {linkLabel}
          </AppText>
        </Pressable>
      ) : null}
    </>
  );

  if (warning) {
    return (
      <View style={[styles.surface, styles.warning]}>
        <LinearGradient
          pointerEvents="none"
          colors={[colors.warningSurfaceTop, colors.warningSurfaceBottom]}
          style={StyleSheet.absoluteFill}
        />
        {content}
      </View>
    );
  }

  return (
    <GlassSurface radius={layout.cardRadius} style={styles.surface}>
      {content}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  surface: {
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  warning: {
    borderColor: colors.warningBorder,
    borderRadius: layout.cardRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  iconCircle: {
    alignItems: 'center',
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '700',
  },
  pillAction: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: 16,
    flexDirection: 'row',
    gap: 4,
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roundAction: {
    alignItems: 'center',
    backgroundColor: colors.fillControl,
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  actionLabel: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  link: {
    alignSelf: 'flex-start',
    marginLeft: 48,
    minHeight: 32,
    justifyContent: 'center',
  },
});
