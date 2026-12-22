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
    [MarkerTone.Low, colors.white],
  ])(
    'a %s mixed station shows classic and electric counts in its tone color',
    async (tone, color) => {
      await render(<StationCountMarker count={8} ebikes={3} tone={tone} />);

      expect(screen.getByLabelText('bike')).toBeOnTheScreen();
      expect(screen.getByText('5')).toHaveStyle({ color });
      expect(screen.getByLabelText('bolt')).toBeOnTheScreen();
      expect(screen.getByText('3')).toHaveStyle({ color });
    },
  );

  test('a low count fills the pill with the warning marker color', async () => {
    await render(<StationCountMarker count={1} ebikes={0} tone={MarkerTone.Low} />);

    expect(screen.getByTestId('station-count-marker')).toHaveStyle({
      backgroundColor: colors.warningMarker,
    });
  });

  test.each([0, undefined])(
    'a classic-only station omits the bolt icon when ebikes is %s',
    async (ebikes) => {
      await render(<StationCountMarker count={5} ebikes={ebikes} tone={MarkerTone.Normal} />);

      expect(screen.getByLabelText('bike')).toBeOnTheScreen();
      expect(screen.getByText('5')).toHaveStyle({ color: colors.accentText });
      expect(screen.queryByLabelText('bolt')).toBeNull();
    },
  );

  test('an e-bike-only station omits the bike icon', async () => {
    await render(<StationCountMarker count={3} ebikes={3} tone={MarkerTone.Normal} />);

    expect(screen.getByLabelText('bolt')).toBeOnTheScreen();
    expect(screen.getByText('3')).toHaveStyle({ color: colors.accentText });
    expect(screen.queryByLabelText('bike')).toBeNull();
  });

  test('an empty station is a hollow pill with a dashed outline and a gray 0', async () => {
    await render(<StationCountMarker count={0} ebikes={0} tone={MarkerTone.Empty} />);

    expect(screen.getByTestId('station-count-marker')).toHaveStyle({ borderStyle: 'dashed' });
    expect(screen.getByText('0')).toHaveStyle({ color: colors.textTertiary });
    expect(screen.getByLabelText('bike')).toBeOnTheScreen();
    expect(screen.queryByLabelText('bolt')).toBeNull();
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

  test.each([
    [8, 3, '5 classic · 3 e-bike'],
    [8, 0, '8 classic'],
    [8, undefined, '8 classic'],
    [3, 3, '3 e-bike'],
  ])(
    'a pickup pin with %i bikes and %s e-bikes keeps the bike pin and shows "%s"',
    async (count, ebikes, label) => {
      await render(<StationPinMarker mode={StationMode.Pickup} count={count} ebikes={ebikes} />);

      expect(screen.getByLabelText('bike')).toBeOnTheScreen();
      expect(screen.getByText(label)).toHaveStyle({ color: colors.accentText });
      expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.accent });
    },
  );

  test('a dropoff pin shows a dock and "6 docks"', async () => {
    await render(<StationPinMarker mode={StationMode.Dropoff} count={6} />);

    expect(screen.getByLabelText('dock')).toBeOnTheScreen();
    expect(screen.getByText('6 docks')).toHaveStyle({ color: colors.dropoffText });
    expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.dropoff });
  });

  test('has no pill without a count', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} />);

    expect(screen.queryByText(/classic|e-bike|bikes/)).toBeNull();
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
