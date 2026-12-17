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

export const textClass: Record<TextVariant, string> = {
  [TextVariant.LargeTitle]: 'text-[28px] font-bold tracking-[-0.5px]',
  [TextVariant.Count]: 'text-[30px] font-bold leading-[30px]',
  [TextVariant.Maneuver]: 'text-[26px] font-bold tracking-[-0.5px]',
  [TextVariant.SheetTitle]: 'text-[24px] font-bold tracking-[-0.4px]',
  [TextVariant.Headline]: 'text-[17px] font-semibold',
  [TextVariant.Body]: 'text-[16px]',
  [TextVariant.BodySmall]: 'text-[15px]',
  [TextVariant.Secondary]: 'text-[14px] text-textSecondary',
  [TextVariant.Caption]: 'text-[13px] text-textSecondary',
  [TextVariant.Overline]: 'text-[12px] font-bold tracking-[0.6px]',
};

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
