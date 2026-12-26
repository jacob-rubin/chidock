import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
import { TextVariant } from '@/theme/type';
import { AppText } from './AppText';
import { Button, ButtonKind, ButtonSize } from './Button';
import { GlassSurface } from './GlassSurface';
import { Icon, type IconName, type IconProps } from './Icon';
import { PanelIconButton } from './PanelIconButton';

export enum BannerTone {
  Info = 'info',
  Warning = 'warning',
  Riding = 'riding',
  Dropoff = 'dropoff',
}

export interface BannerProps {
  tone: BannerTone;
  icon: IconProps['name'];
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
  tintColor?: string;
}

const toneStyles: Record<BannerTone, BannerToneStyle> = {
  [BannerTone.Info]: {
    iconBackgroundClass: 'bg-fillControl',
    iconColor: colors.white,
  },
  [BannerTone.Warning]: {
    iconBackgroundClass: 'bg-warning',
    iconColor: colors.ink,
    tintColor: colors.warningSurface,
  },
  [BannerTone.Riding]: {
    iconBackgroundClass: 'bg-riding',
    iconColor: colors.white,
  },
  [BannerTone.Dropoff]: {
    iconBackgroundClass: 'bg-dropoff',
    iconColor: colors.white,
  },
};

function BannerAction({
  actionLabel,
  actionIcon,
  actionAccessibilityLabel,
  onAction,
}: Pick<BannerProps, 'actionLabel' | 'actionIcon' | 'actionAccessibilityLabel' | 'onAction'>) {
  if (!onAction) {
    return null;
  }
  if (actionLabel) {
    return (
      <Button
        kind={ButtonKind.Secondary}
        size={ButtonSize.Compact}
        label={actionLabel}
        icon={actionIcon}
        onPress={onAction}
      />
    );
  }
  return actionIcon ? (
    <PanelIconButton
      icon={actionIcon}
      accessibilityLabel={actionAccessibilityLabel ?? ''}
      onPress={onAction}
    />
  ) : null;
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

  return (
    <GlassSurface
      radius={layout.cardRadius}
      tintColor={toneStyle.tintColor}
      className="gap-[8px] px-[14px] py-[12px]"
    >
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
      {linkLabel && onLink ? (
        <View className="ml-[48px] flex-row">
          <Button
            kind={ButtonKind.Text}
            size={ButtonSize.Compact}
            label={linkLabel}
            onPress={onLink}
          />
        </View>
      ) : null}
    </GlassSurface>
  );
}
