import { render, screen } from '@testing-library/react-native';
import { TextVariant } from '@/lib/theme/type';
import { AppText } from '@/components/ui/AppText';

test('Overline text is uppercase', async () => {
  await render(<AppText variant={TextVariant.Overline}>Pickup</AppText>);

  expect(screen.queryByText('PICKUP')).toBeTruthy();
});
