import type { ViewStyle } from 'react-native';

export const glass = {
  // Keeps gray text readable where the map behind the glass is bright.
  tint: 'rgba(21,23,27,0.55)',
  buttonShadow: {
    boxShadow: '0px 8px 44px rgba(0, 0, 0, 0.45)',
  } satisfies ViewStyle,
} as const;
