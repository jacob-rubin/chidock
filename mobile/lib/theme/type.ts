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
