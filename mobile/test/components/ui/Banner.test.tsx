import { fireEvent, render, screen } from '@testing-library/react-native';
import { Banner, BannerTone } from '@/components/ui/Banner';
import { IconName } from '@/components/ui/Icon';
import { colors } from '@/theme/colors';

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

test('a Warning banner renders the icon the caller passed', async () => {
  await render(<Banner tone={BannerTone.Warning} icon={IconName.CloudOff} title="Stale data" />);

  expect(screen.queryByLabelText(IconName.CloudOff)).toBeTruthy();
  expect(screen.queryByLabelText(IconName.Warning)).toBeNull();
});

test('an icon-only Banner action uses its accessibility label', async () => {
  await render(
    <Banner
      tone={BannerTone.Info}
      icon={IconName.CloudOff}
      title="Offline"
      actionIcon={IconName.Close}
      actionAccessibilityLabel="Dismiss"
      onAction={() => undefined}
    />,
  );

  expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: IconName.Close })).toBeNull();
});

test.each([
  ['labeled', { actionLabel: 'Got it' }, 'Got it'],
  ['icon-only', { actionIcon: IconName.Close, actionAccessibilityLabel: 'Dismiss' }, 'Dismiss'],
])('a Banner action is solid (%s)', async (_kind, action, name) => {
  await render(
    <Banner
      tone={BannerTone.Info}
      icon={IconName.CloudOff}
      title="Offline"
      onAction={() => undefined}
      {...action}
    />,
  );

  expect(screen.getByRole('button', { name }).props).toMatchObject({
    buttonStyle: 'bordered',
    tint: colors.textPrimary,
  });
});
