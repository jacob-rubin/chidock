import { render, screen } from '@testing-library/react-native';
import { TextVariant } from '@/theme/type';
import { AppText } from '@/components/ui/AppText';

test('Overline text is uppercase', async () => {
  await render(<AppText variant={TextVariant.Overline}>Pickup</AppText>);

  expect(screen.queryByText('PICKUP')).toBeTruthy();
});

test.each([
  [TextVariant.LargeTitle, 28],
  [TextVariant.Count, 30],
  [TextVariant.Maneuver, 26],
  [TextVariant.SheetTitle, 24],
  [TextVariant.Headline, 17],
  [TextVariant.Body, 16],
  [TextVariant.BodySmall, 15],
  [TextVariant.Secondary, 14],
  [TextVariant.Caption, 13],
  [TextVariant.Overline, 12],
])('%s text is %dpt', async (variant, fontSize) => {
  await render(<AppText variant={variant}>SAMPLE</AppText>);

  expect(screen.getByText('SAMPLE')).toHaveStyle({ fontSize });
});
