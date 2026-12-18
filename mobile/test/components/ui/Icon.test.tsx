import { render } from '@testing-library/react-native';
import { Icon, IconName } from '@/components/ui/Icon';

test.each([
  [IconName.Bike, 3],
  [IconName.Locate, 1],
])('%s has the designed number of SVG children', async (name, childCount) => {
  const { container } = await render(<Icon name={name} />);
  const group = container.queryAll((instance) => instance.type === 'RNSVGGroup')[0];

  expect(group?.children ?? []).toHaveLength(childCount);
});
