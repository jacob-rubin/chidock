import type { ViewStyle } from 'react-native';

export const glass = {
  // Keeps gray text readable where the map behind the glass is bright.
  tint: 'rgba(21,23,27,0.55)',
  gradientColors: ['rgba(62,64,70,0.64)', 'rgba(34,36,42,0.52)'] as const,
  borderColor: 'rgba(255,255,255,0.13)',
  borderWidth: 1,
  blurIntensity: 40,
  shadow: {
    boxShadow: '0px 12px 68px rgba(0, 0, 0, 0.5)',
  } satisfies ViewStyle,
  buttonShadow: {
    boxShadow: '0px 8px 44px rgba(0, 0, 0, 0.45)',
  } satisfies ViewStyle,
} as const;
