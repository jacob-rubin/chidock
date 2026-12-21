import { StationMode } from '@chidock/shared/mobile';
import { render, screen } from '@testing-library/react-native';
import { CommuteOriginMarker } from '@/components/map/CommuteOriginMarker';
import { DestinationMarker } from '@/components/map/DestinationMarker';
import { LegTimeLabel } from '@/components/map/LegTimeLabel';
import { MarkerTone } from '@/types/mapTypes';
import { StationCountMarker } from '@/components/map/StationCountMarker';
import { StationPinMarker } from '@/components/map/StationPinMarker';
import { colors } from '@/theme/colors';
import { IconName } from '@/components/ui/Icon';

describe('StationCountMarker', () => {
  test.each([
    [MarkerTone.Normal, colors.accentText],
    [MarkerTone.Muted, colors.textTertiary],
  ])('a %s count is drawn in its tone color', async (tone, color) => {
    await render(<StationCountMarker count={8} tone={tone} />);

    expect(screen.getByText('8')).toHaveStyle({ color });
    expect(screen.getByLabelText('bike')).toBeOnTheScreen();
  });

  test('a low count fills the pill with the warning marker color', async () => {
    await render(<StationCountMarker count={1} tone={MarkerTone.Low} />);

    expect(screen.getByTestId('station-count-marker')).toHaveStyle({
      backgroundColor: colors.warningMarker,
    });
  });

  test('an empty station is a hollow pill with a dashed outline and a gray 0', async () => {
    await render(<StationCountMarker count={0} tone={MarkerTone.Empty} />);

    expect(screen.getByTestId('station-count-marker')).toHaveStyle({ borderStyle: 'dashed' });
    expect(screen.getByText('0')).toHaveStyle({ color: colors.textTertiary });
    expect(screen.getByLabelText('bike')).toBeOnTheScreen();
  });
});

describe('StationPinMarker', () => {
  test.each([StationMode.Pickup, StationMode.Dropoff])(
    'keeps the centered %s layout intact for MapKit',
    async (mode) => {
      await render(<StationPinMarker mode={mode} count={6} />);

      const frame = screen.getByTestId('station-pin').parent;
      expect(frame).toHaveProp('collapsable', false);
      expect(frame).toHaveStyle({ alignItems: 'center', justifyContent: 'center' });
    },
  );

  test('a pickup pin shows a bike and "8 bikes"', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} count={8} />);

    expect(screen.getByLabelText('bike')).toBeOnTheScreen();
    expect(screen.getByText('8 bikes')).toHaveStyle({ color: colors.accentText });
    expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.accent });
  });

  test('a dropoff pin shows a dock and "6 docks"', async () => {
    await render(<StationPinMarker mode={StationMode.Dropoff} count={6} />);

    expect(screen.getByLabelText('dock')).toBeOnTheScreen();
    expect(screen.getByText('6 docks')).toHaveStyle({ color: colors.dropoffText });
    expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.dropoff });
  });

  test('has no pill without a count', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} />);

    expect(screen.queryByText(/bikes/)).toBeNull();
  });
});

test('DestinationMarker is a light circle with an optional icon', async () => {
  await render(<DestinationMarker icon={IconName.Work} />);

  expect(screen.getByTestId('destination-marker')).toHaveStyle({
    backgroundColor: colors.textPrimary,
    borderColor: colors.inkRaised,
    width: 32,
  });
  expect(screen.getByLabelText('work')).toBeOnTheScreen();
});

test('LegTimeLabel shows its text and icon', async () => {
  await render(<LegTimeLabel text="9 min" icon={IconName.Bike} />);

  expect(screen.getByText('9 min')).toBeOnTheScreen();
  expect(screen.getByLabelText('bike')).toBeOnTheScreen();
});

test('CommuteOriginMarker is an accent circle with an optional pill beside it', async () => {
  await render(<CommuteOriginMarker icon={IconName.Home} label="You're 3.1 km south" />);

  expect(screen.getByTestId('commute-origin-marker').parent).toHaveProp('collapsable', false);
  expect(screen.getByTestId('commute-origin-marker')).toHaveStyle({
    backgroundColor: colors.accent,
  });
  expect(screen.getByLabelText('home')).toBeOnTheScreen();
  expect(screen.getByText("You're 3.1 km south")).toBeOnTheScreen();
});
