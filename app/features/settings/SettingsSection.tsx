import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';

export const ROW_PADDING = 16;

export interface SettingsSectionProps {
  title: string;
  caption?: string;
  /** Where separators start, measured from the group's leading edge. */
  separatorInset?: number;
  children: ReactNode;
}

export function SettingsSection({
  title,
  caption,
  separatorInset = ROW_PADDING,
  children,
}: SettingsSectionProps) {
  const rows = Children.toArray(children);

  return (
    <View className="mt-[22px]">
      <AppText
        accessibilityRole="header"
        color={colors.textSecondary}
        className="mb-[7px] ml-[16px] !text-[13px] font-semibold uppercase tracking-[0.3px]"
      >
        {title}
      </AppText>
      <View className="overflow-hidden rounded-[24px] bg-fillCard">
        {rows.map((row, index) => (
          <Fragment key={isValidElement(row) && row.key !== null ? row.key : index}>
            {index > 0 ? (
              <View
                className="bg-separator"
                style={{ height: StyleSheet.hairlineWidth, marginLeft: separatorInset }}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {caption ? (
        <AppText variant={TextVariant.Caption} className="mx-[16px] mt-[8px]">
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}
