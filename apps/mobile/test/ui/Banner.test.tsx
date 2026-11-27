import { fireEvent, render, screen } from '@testing-library/react-native';
import { Banner, BannerTone } from '../../src/ui/Banner';
import { IconName } from '../../src/ui/Icon';

test('Banner renders its title, body, and action', async () => {
  await render(
    <Banner
      tone={BannerTone.Info}
      icon={IconName.CloudOff}
      title="Can't reach the server"
      body="Showing the last saved station data."
      actionLabel="Got it"
      onAction={() => undefined}
    />,
  );

  expect(screen.queryByText("Can't reach the server")).toBeTruthy();
  expect(screen.queryByText('Showing the last saved station data.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Got it' })).toBeTruthy();
});

test('Banner calls onAction when its action is pressed', async () => {
  const onAction = jest.fn();
  await render(
    <Banner
      tone={BannerTone.Info}
      icon={IconName.CloudOff}
      title="Can't reach the server"
      actionLabel="Got it"
      onAction={onAction}
    />,
  );
  const action = screen.queryByRole('button', { name: 'Got it' });

  expect(action).not.toBeNull();
  if (action) {
    await fireEvent.press(action);
  }
  expect(onAction).toHaveBeenCalledTimes(1);
});
