import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

test('nativewind className', async () => {
  await render(<View testID="box" className="h-11 bg-accent" />);
  console.log(JSON.stringify(screen.getByTestId('box').props.style, null, 2));
});
