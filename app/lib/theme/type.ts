import type { TextStyle } from 'react-native';
import { colors } from './colors';

export enum TextVariant {
  LargeTitle = 'largeTitle',
  Count = 'count',
  Maneuver = 'maneuver',
  SheetTitle = 'sheetTitle',
  Headline = 'headline',
  Body = 'body',
  BodySmall = 'bodySmall',
  Secondary = 'secondary',
  Caption = 'caption',
  Overline = 'overline',
}

export const textStyles: Record<TextVariant, TextStyle> = {
  [TextVariant.LargeTitle]: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  [TextVariant.Count]: { fontSize: 30, fontWeight: '700', lineHeight: 30 },
  [TextVariant.Maneuver]: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  [TextVariant.SheetTitle]: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  [TextVariant.Headline]: { fontSize: 17, fontWeight: '600' },
  [TextVariant.Body]: { fontSize: 16, fontWeight: '400' },
  [TextVariant.BodySmall]: { fontSize: 15, fontWeight: '400' },
  [TextVariant.Secondary]: { fontSize: 14, fontWeight: '400', color: colors.textSecondary },
  [TextVariant.Caption]: { fontSize: 13, fontWeight: '400', color: colors.textSecondary },
  [TextVariant.Overline]: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
};
