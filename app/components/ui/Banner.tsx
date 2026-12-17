import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
import { TextVariant } from '@/lib/theme/type';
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
  actionAccessibilityLabel?: string;
  onAction?: () => void;
  linkLabel?: string;
  onLink?: () => void;
}

interface BannerToneStyle {
  iconBackgroundClass: string;
  iconColor: string;
  surface: 'glass' | 'warning';
}

const toneStyles: Record<BannerTone, BannerToneStyle> = {
  [BannerTone.Info]: {
    iconBackgroundClass: 'bg-fillControl',
    iconColor: colors.white,
    surface: 'glass',
  },
  [BannerTone.Warning]: {
    iconBackgroundClass: 'bg-warning',
    iconColor: colors.ink,
    surface: 'warning',
  },
  [BannerTone.Riding]: {
    iconBackgroundClass: 'bg-riding',
    iconColor: colors.white,
    surface: 'glass',
  },
  [BannerTone.Dropoff]: {
    iconBackgroundClass: 'bg-dropoff',
    iconColor: colors.white,
    surface: 'glass',
  },
};

function BannerAction({
  actionLabel,
  actionIcon,
  actionAccessibilityLabel,
  onAction,
}: Pick<BannerProps, 'actionLabel' | 'actionIcon' | 'actionAccessibilityLabel' | 'onAction'>) {
  if (actionLabel) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onAction}
        className="min-h-[32px] flex-row items-center justify-center gap-[4px] rounded-[16px] bg-fillControl px-[12px] py-[6px] active:opacity-70"
      >
        {actionIcon ? <Icon name={actionIcon} size={16} /> : null}
        <AppText
          variant={TextVariant.Secondary}
          color={colors.textPrimary}
          className="font-semibold"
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
        accessibilityLabel={actionAccessibilityLabel}
        onPress={onAction}
        className="h-[36px] w-[36px] items-center justify-center rounded-[18px] bg-fillControl active:opacity-70"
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
  actionAccessibilityLabel,
  onAction,
  linkLabel,
  onLink,
}: BannerProps) {
  const toneStyle = toneStyles[tone];
  const content = (
    <>
      <View className="flex-row items-center gap-[12px]">
        <View
          className={`h-[36px] w-[36px] items-center justify-center rounded-[18px] ${toneStyle.iconBackgroundClass}`}
        >
          <Icon name={icon} size={21} color={toneStyle.iconColor} />
        </View>
        <View className="flex-1 gap-[2px]">
          <AppText className="font-bold">{title}</AppText>
          {body ? (
            <AppText variant={TextVariant.Secondary} color={colors.textMuted}>
              {body}
            </AppText>
          ) : null}
        </View>
        <BannerAction
          actionLabel={actionLabel}
          actionIcon={actionIcon}
          actionAccessibilityLabel={actionAccessibilityLabel}
          onAction={onAction}
        />
      </View>
      {linkLabel ? (
        <Pressable
          accessibilityRole="link"
          onPress={onLink}
          className="ml-[48px] min-h-[32px] justify-center self-start"
        >
          <AppText
            variant={TextVariant.Secondary}
            color={colors.accentText}
            className="font-semibold"
          >
            {linkLabel}
          </AppText>
        </Pressable>
      ) : null}
    </>
  );

  if (toneStyle.surface === 'warning') {
    return (
      <View className="gap-[8px] overflow-hidden rounded-card border border-warningBorder px-[14px] py-[12px]">
        <LinearGradient
          pointerEvents="none"
          colors={[colors.warningSurfaceTop, colors.warningSurfaceBottom]}
          className="absolute inset-0"
        />
        {content}
      </View>
    );
  }

  return (
    <GlassSurface radius={layout.cardRadius} className="gap-[8px] px-[14px] py-[12px]">
      {content}
    </GlassSurface>
  );
}
