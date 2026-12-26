import { render } from '@testing-library/react-native';
import { Icon, IconName, type IconProps } from '@/components/ui/Icon';
import { symbols } from '@/components/ui/symbols';

test.each<[IconProps['name'], number]>([
  [IconName.Bike, 3],
  [IconName.Bolt, 1],
  [IconName.Locate, 1],
])('%s has the designed number of SVG children', async (name, childCount) => {
  const { container } = await render(<Icon name={name} />);
  const group = container.queryAll((instance) => instance.type === 'RNSVGGroup')[0];

  expect(group?.children ?? []).toHaveLength(childCount);
});

test('maps IconName.Bolt to the filled bolt SF Symbol', () => {
  expect(symbols[IconName.Bolt]).toBe('bolt.fill');
});
