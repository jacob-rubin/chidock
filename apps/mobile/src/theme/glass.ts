import type { ViewStyle } from 'react-native';

export const glass = {
  gradientColors: ['rgba(62,64,70,0.64)', 'rgba(34,36,42,0.52)'] as const,
  borderColor: 'rgba(255,255,255,0.13)',
  borderWidth: 1,
  blurIntensity: 40,
  shadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 34,
    elevation: 12,
  } satisfies ViewStyle,
  buttonShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 22,
    elevation: 8,
  } satisfies ViewStyle,
} as const;
