/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './routes/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './features/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        mapBase: '#1C1F25',
        ink: '#15171B',
        inkRaised: '#1B1D22',
        textPrimary: '#F2F2F7',
        textSecondary: '#AEAEB2',
        textTertiary: '#8E8E93',
        textMuted: '#D1D1D6',
        white: '#FFFFFF',
        accent: '#1A73E8',
        accentText: '#71A8F1',
        dropoff: '#C2410C',
        dropoffText: '#FF9F5A',
        dropoffRoute: '#FF8A3D',
        riding: '#1E7F45',
        warning: '#FBBF24',
        warningMarker: '#B45309',
        danger: '#E5484D',
        fillControl: 'rgba(120,120,128,0.28)',
        fillCard: 'rgba(80,82,90,0.42)',
        separator: 'rgba(84,84,88,0.6)',
        grabber: 'rgba(235,235,245,0.3)',
        warningBorder: 'rgba(255,190,140,0.22)',
      },
      borderRadius: {
        panel: 42,
        card: 24,
        search: 27,
      },
      spacing: {
        screen: '16px',
        control: '10px',
        panel: '8px',
      },
    },
  },
  plugins: [],
};
