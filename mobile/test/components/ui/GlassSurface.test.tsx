import { render, screen } from '@testing-library/react-native';
import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { AppText } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { colors } from '@/theme/colors';

const surfaceOf = (text: string) => screen.getByText(text).parent;

beforeEach(() => jest.mocked(isGlassEffectAPIAvailable).mockReturnValue(true));
afterEach(() => jest.mocked(isGlassEffectAPIAvailable).mockReturnValue(false));

test('uses dark native glass with the given tint', async () => {
  await render(
    <GlassSurface radius={24} tintColor={colors.warningSurface} interactive>
      <AppText>Notice</AppText>
    </GlassSurface>,
  );

  expect(surfaceOf('Notice')?.props).toMatchObject({
    colorScheme: 'dark',
    isInteractive: true,
    tintColor: colors.warningSurface,
  });
});

test('a surface inside glass is a plain fill', async () => {
  await render(
    <GlassSurface radius={42}>
      <GlassSurface radius={24}>
        <AppText>Card</AppText>
      </GlassSurface>
    </GlassSurface>,
  );

  expect(surfaceOf('Card')?.props).not.toHaveProperty('colorScheme');
  expect(surfaceOf('Card')).toHaveStyle({ backgroundColor: colors.fillCard, borderRadius: 24 });
});
