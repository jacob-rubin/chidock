import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme/colors';
import { layout } from '@/lib/theme/layout';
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
    <View style={styles.section}>
      <AppText accessibilityRole="header" color={colors.textSecondary} style={styles.title}>
        {title}
      </AppText>
      <View style={styles.group}>
        {rows.map((row, index) => (
          <Fragment key={isValidElement(row) && row.key !== null ? row.key : index}>
            {index > 0 ? <View style={[styles.separator, { marginLeft: separatorInset }]} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {caption ? (
        <AppText variant={TextVariant.Caption} style={styles.caption}>
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 22,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 7,
    marginLeft: ROW_PADDING,
    textTransform: 'uppercase',
  },
  group: {
    backgroundColor: colors.fillCard,
    borderRadius: layout.cardRadius,
    overflow: 'hidden',
  },
  separator: {
    backgroundColor: colors.separator,
    height: StyleSheet.hairlineWidth,
  },
  caption: {
    marginHorizontal: ROW_PADDING,
    marginTop: 8,
  },
});
