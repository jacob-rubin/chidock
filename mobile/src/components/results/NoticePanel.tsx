import { View } from 'react-native';
import { colors } from '@/theme/colors';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';
import { Button, ButtonKind } from '@/components/ui/Button';
import { Icon, type IconName, type IconProps } from '@/components/ui/Icon';
import { Panel } from '@/components/ui/Panel';

export interface NoticeAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
}

export interface NoticePanelProps {
  icon: IconProps['name'];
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
      <View className="flex-row items-center gap-[14px] px-[6px] pt-[10px]">
        <View className="h-[52px] w-[52px] items-center justify-center rounded-[26px] bg-fillControl">
          <Icon name={icon} size={24} color={colors.textMuted} />
        </View>
        <View className="flex-1 gap-[2px]">
          <AppText className="!text-[22px] font-bold" accessibilityRole="header">
            {title}
          </AppText>
          {subtitle ? <AppText variant={TextVariant.Secondary}>{subtitle}</AppText> : null}
        </View>
      </View>
      {body ? (
        <AppText
          variant={TextVariant.BodySmall}
          color={colors.textMuted}
          className="mb-[4px] px-[6px] leading-[21px]"
        >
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
