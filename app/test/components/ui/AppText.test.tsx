import { render, screen } from '@testing-library/react-native';
import { TextVariant } from '../../src/theme/type';
import { AppText } from '../../src/ui/AppText';

test('Overline text is uppercase', async () => {
  await render(<AppText variant={TextVariant.Overline}>Pickup</AppText>);

  expect(screen.queryByText('PICKUP')).toBeTruthy();
});
