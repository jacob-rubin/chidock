import { StationMode } from '@chidock/shared/mobile';
import { render, screen, within } from '@testing-library/react-native';
import { CommuteOriginMarker } from '@/components/map/CommuteOriginMarker';
import { DestinationMarker } from '@/components/map/DestinationMarker';
import { LegTimeLabel } from '@/components/map/LegTimeLabel';
import { MarkerTone, PillSide } from '@/types/mapTypes';
import { StationCountMarker } from '@/components/map/StationCountMarker';
import { StationPinMarker } from '@/components/map/StationPinMarker';
import { colors } from '@/theme/colors';
import { layout } from '@/theme/layout';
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

  test('a classic-only station omits the bolt icon', async () => {
    await render(<StationCountMarker count={5} ebikes={0} tone={MarkerTone.Normal} />);

    expect(screen.getByLabelText('bike')).toBeOnTheScreen();
    expect(screen.getByText('5')).toHaveStyle({ color: colors.accentText });
    expect(screen.queryByLabelText('bolt')).toBeNull();
  });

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

  test.each([
    [8, 3, MarkerTone.Normal, '5 classic · 3 e-bike'],
    [1, 1, MarkerTone.Low, '1 e-bike'],
    [0, 0, MarkerTone.Empty, '0 bikes'],
  ])(
    'VoiceOver reads %i bikes with %i e-bikes as one label',
    async (count, ebikes, tone, label) => {
      await render(<StationCountMarker count={count} ebikes={ebikes} tone={tone} />);

      expect(screen.getByLabelText(label)).toHaveProp('accessible', true);
    },
  );
});

describe('StationPinMarker', () => {
  const bikes = { count: 8, ebikes: 3, side: PillSide.Right };
  const docks = { count: 6, side: PillSide.Left };

  test('keeps a symmetric frame, as wide as the camera reserves, for MapKit', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} pill={bikes} />);

    const frame = screen.getByTestId('station-pin').parent;
    expect(frame).toHaveProp('collapsable', false);
    expect(frame).toHaveStyle({
      alignItems: 'center',
      justifyContent: 'center',
      width: 2 * layout.stationPinHalfWidth,
    });
  });

  test('a pickup pin shows a bike and the classic and e-bike counts as icons', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} pill={bikes} />);

    expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.accent });
    const pill = within(screen.getByTestId('station-pin-pill'));
    expect(pill.getByLabelText('bike')).toBeOnTheScreen();
    expect(pill.getByText('5')).toHaveStyle({ color: colors.accentText });
    expect(pill.getByLabelText('bolt')).toBeOnTheScreen();
    expect(pill.getByText('3')).toHaveStyle({ color: colors.accentText });
  });

  test('a dropoff pin shows a dock and "6 docks"', async () => {
    await render(<StationPinMarker mode={StationMode.Dropoff} pill={docks} />);

    expect(screen.getByLabelText('dock')).toBeOnTheScreen();
    expect(screen.getByText('6 docks')).toHaveStyle({ color: colors.dropoffText });
    expect(screen.getByTestId('station-pin')).toHaveStyle({ backgroundColor: colors.dropoff });
  });

  test.each([
    [PillSide.Left, { left: 0, alignItems: 'flex-end' } as const],
    [PillSide.Right, { right: 0, alignItems: 'flex-start' } as const],
  ])('the pill opens to the %s, next to the pin', async (side, style) => {
    await render(<StationPinMarker mode={StationMode.Dropoff} pill={{ count: 6, side }} />);

    expect(screen.getByTestId('station-pin-pill')).toHaveStyle({
      ...style,
      width: layout.stationPillWidth,
    });
  });

  test('has no pill without counts', async () => {
    await render(<StationPinMarker mode={StationMode.Pickup} />);

    expect(screen.queryByTestId('station-pin-pill')).toBeNull();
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
