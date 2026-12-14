import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { colors } from '../../src/theme/colors';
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

test('a Warning banner renders the icon the caller passed', async () => {
  await render(<Banner tone={BannerTone.Warning} icon={IconName.CloudOff} title="Stale data" />);

  expect(screen.queryByLabelText(IconName.CloudOff)).toBeTruthy();
  expect(screen.queryByLabelText(IconName.Warning)).toBeNull();
});

test.each([
  [BannerTone.Warning, colors.warningBorder],
  [BannerTone.Info, undefined],
  [BannerTone.Riding, undefined],
  [BannerTone.Dropoff, undefined],
])('a %s banner has the warning border only for the Warning tone', async (tone, borderColor) => {
  await render(<Banner tone={tone} icon={IconName.CloudOff} title="Stale data" />);
  const root = screen.toJSON();

  if (!root || Array.isArray(root)) {
    throw new Error('Banner should render one root view');
  }
  expect(StyleSheet.flatten(root.props.style).borderColor).toBe(borderColor);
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
