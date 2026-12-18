import { render, screen } from '@testing-library/react-native';
import { RouteLine } from '@/components/map/RouteLine';
import { RouteState, RouteStyle } from '@/components/map/scene';
import { colors } from '@/lib/theme/colors';

const points = [
  { lat: 41.8781, lng: -87.6298 },
  { lat: 41.88, lng: -87.63 },
];

function polylines() {
  return screen.getAllByTestId('map-polyline').map((line) => line.props);
}

test('a walking leg is a dotted line of round 5-point dots', async () => {
  await render(<RouteLine style={RouteStyle.Walk} state={RouteState.Active} points={points} />);

  expect(polylines()).toEqual([
    expect.objectContaining({
      coordinates: [
        { latitude: 41.8781, longitude: -87.6298 },
        { latitude: 41.88, longitude: -87.63 },
      ],
      strokeColor: colors.textMuted,
      strokeWidth: 5,
      lineDashPattern: [0, 9],
      lineCap: 'round',
    }),
  ]);
});

test('a ride leg is an accent line over a wider ink outline', async () => {
  await render(<RouteLine style={RouteStyle.Ride} state={RouteState.Active} points={points} />);

  expect(polylines()).toEqual([
    expect.objectContaining({ strokeColor: colors.ink, strokeWidth: 12, lineCap: 'round' }),
    expect.objectContaining({ strokeColor: colors.accentText, strokeWidth: 7, lineJoin: 'round' }),
  ]);
});

test('a completed leg is muted gray at 55% opacity', async () => {
  await render(<RouteLine style={RouteStyle.Ride} state={RouteState.Completed} points={points} />);

  expect(polylines()[1]).toEqual(
    expect.objectContaining({ strokeColor: 'rgba(142,142,147,0.55)', strokeWidth: 7 }),
  );
});

test('an upcoming leg keeps its color at 40% opacity', async () => {
  await render(<RouteLine style={RouteStyle.Walk} state={RouteState.Upcoming} points={points} />);

  expect(polylines()[0]).toEqual(
    expect.objectContaining({ strokeColor: 'rgba(209,209,214,0.4)', lineDashPattern: [0, 9] }),
  );
});
