import { useLocationStore } from '@/stores/locationStore';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { api } from '@/services/api/client';
import { ApiErrorCode, SelectionWarning, TripOutcome, type Trip } from '@/services/api/types';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { OriginKind, type JourneyRequest } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { LocationBinder } from '@/test/helpers/LocationBinder';

import {
  CameraKind,
  MarkerKind,
  MarkerTone,
  PillSide,
  RouteState,
  RouteStyle,
} from '@/types/mapTypes';
import { layout } from '@/theme/layout';
import { EMPTY_SCENE, useMapScene } from '@/stores/mapStore';
import { ResultsScreen } from '@/screens/results/ResultsScreen';
import { useCommutesStore } from '@/stores/commutesStore';
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settingsStore';
import { DistanceUnit } from '@/types/distanceUnit';
import {
  dropoffStation,
  DROPOFF_AT,
  fromMyLocation,
  homeToWorkCommute,
  LOOP,
  NAVY_PIER,
  okTrip,
  OUTSIDE_CHICAGO,
  outsideTrip,
  PICKUP_AT,
  pickupStation,
  reportedBefore,
  walkInsteadTrip,
} from '@/test/fixtures/trip';
import { denyLocation, grantLocation } from '@/test/helpers/location';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  router: { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

let trip: jest.SpiedFunction<typeof api.trip>;
let client: QueryClient;

/** The design's trip with stations that reported 40 s and 1 min ago. */
function liveTrip(overrides: Partial<Trip> = {}): Trip {
  const now = new Date();
  return okTrip({
    pickup: pickupStation({ lastReportedAt: reportedBefore(now, 43) }),
    dropoff: dropoffStation({ lastReportedAt: reportedBefore(now, 65) }),
    ...overrides,
  });
}

async function renderResults(request: JourneyRequest | null) {
  if (request) {
    useJourney.getState().setRequest(request);
  }
  return render(
    <QueryClientProvider client={client}>
      <LocationBinder />
      <ResultsScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  trip = jest.spyOn(api, 'trip').mockResolvedValue(liveTrip());
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  useLocationStore.setState(useLocationStore.getInitialState());
  grantLocation(LOOP);
  useMapScene.setState(EMPTY_SCENE);
  useJourney.getState().clear();
  useSettings.setState(DEFAULT_SETTINGS);
  useCommutesStore.setState({ commutes: [] });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

test('without a trip request it returns home', async () => {
  await renderResults(null);
  expect(mockRedirect).toHaveBeenCalledWith('/');
});

test('shows "Finding stations…" while the trip loads', async () => {
  trip.mockReturnValue(new Promise(() => undefined));
  await renderResults(fromMyLocation());

  expect(screen.getByText('Finding stations…')).toBeOnTheScreen();
  expect(screen.getByText('My location')).toBeOnTheScreen();
});

describe('ready', () => {
  test('shows the pickup and dropoff cards with walks, counts, and report ages', async () => {
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen());
    expect(screen.getAllByText('Work')).toHaveLength(2);
    expect(screen.getByText(/^14 min by bike · arrive \d{1,2}:\d{2}/)).toBeOnTheScreen();
    expect(screen.getByText('PICKUP')).toBeOnTheScreen();
    expect(screen.getByText('3 min walk · 0.1 mi')).toBeOnTheScreen();
    expect(screen.getByText('8')).toBeOnTheScreen();
    expect(screen.getByText('bikes')).toBeOnTheScreen();
    expect(screen.getByText('5 classic · 3 e-bike · updated 40 s ago')).toBeOnTheScreen();
    expect(screen.getByText('DROPOFF')).toBeOnTheScreen();
    expect(screen.getByText('Wells St & Hubbard St')).toBeOnTheScreen();
    expect(screen.getByText('2 min walk to Work · 0.1 mi')).toBeOnTheScreen();
    expect(screen.getByText('6')).toBeOnTheScreen();
    expect(screen.getByText('open docks')).toBeOnTheScreen();
    expect(screen.getByText('of 19 docks · updated 1 min ago')).toBeOnTheScreen();
    expect(trip).toHaveBeenCalledWith({ from: LOOP, to: NAVY_PIER, minBikes: 2, minDocks: 2 });
  });

  test('draws both stations and the destination and fits the camera to them', async () => {
    await renderResults(fromMyLocation());

    await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(3));
    const { markers, routes, camera, dimmed } = useMapScene.getState();
    expect(markers).toEqual([
      {
        kind: MarkerKind.Pickup,
        id: 'pickup-1',
        at: PICKUP_AT,
        pill: { count: 8, ebikes: 3, side: PillSide.Right },
      },
      {
        kind: MarkerKind.Dropoff,
        id: 'dropoff-1',
        at: DROPOFF_AT,
        pill: { count: 6, side: PillSide.Left },
      },
      { kind: MarkerKind.Destination, id: 'destination', at: NAVY_PIER },
    ]);
    expect(routes).toEqual([]);
    expect(dimmed).toBe(false);
    expect(camera).toMatchObject({
      kind: CameraKind.Fit,
      points: [LOOP, PICKUP_AT, DROPOFF_AT, NAVY_PIER],
      padding: {
        left: layout.stationPinHalfWidth,
        right: layout.stationPinHalfWidth,
        bottom: 460,
      },
    });
  });

  test('"See route" keeps this trip for the route screen', async () => {
    const answer = liveTrip();
    trip.mockResolvedValue(answer);
    await renderResults(fromMyLocation());
    await waitFor(() => expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'See route' }));

    expect(useJourney.getState().selectedTrip).toEqual({
      trip: answer,
      minBikes: 2,
      minDocks: 2,
      plannedAt: expect.any(Date),
    });
    expect(router.push).toHaveBeenCalledWith('/route');
    const selected = useJourney.getState().selectedTrip;
    await act(async () => {
      client.setQueriesData({ queryKey: ['trip'] }, walkInsteadTrip());
    });
    await waitFor(() => expect(screen.getByText(/Just walk/)).toBeOnTheScreen());
    expect(useJourney.getState().selectedTrip).toBe(selected);
  });

  test('close clears the trip and goes home; back goes back', async () => {
    await renderResults(fromMyLocation());
    await waitFor(() => expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'See route' }));
    expect(useJourney.getState().selectedTrip).not.toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    expect(useJourney.getState().request).toBeNull();
    expect(useJourney.getState().selectedTrip).toBeNull();
  });

  test('stale data grays the counts and shows the outdated banner', async () => {
    trip.mockResolvedValue(
      liveTrip({
        snapshot: { fetchedAt: '2026-11-26T14:17:20Z', ageSeconds: 840, stale: true },
      }),
    );
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('Data may be outdated')).toBeOnTheScreen());
    expect(screen.getByText('Station counts last updated 14 min ago')).toBeOnTheScreen();
    expect(screen.getByText('8')).toHaveStyle({ color: '#8E8E93' });

    await fireEvent.press(screen.getByRole('button', { name: 'Refresh station data' }));
    await waitFor(() => expect(trip).toHaveBeenCalledTimes(2));
  });
});

describe('warnings', () => {
  test('few bikes: the banner, the warned pickup card, and a dotted walk to it', async () => {
    trip.mockResolvedValue(
      liveTrip({
        pickup: pickupStation({
          bikes: 1,
          ebikes: 1,
          lastReportedAt: reportedBefore(new Date(), 65),
        }),
        warnings: [SelectionWarning.LowAvailabilityPickup],
      }),
    );
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('Few bikes nearby.')).toBeOnTheScreen());
    expect(
      screen.getByText('No station within a 5-min walk has 2 or more. This one has the most.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('PICKUP')).toBeOnTheScreen();
    expect(screen.getByText('1')).toHaveStyle({ color: '#FBBF24' });
    expect(screen.getByText('bike')).toBeOnTheScreen();
    expect(screen.queryByText('DROPOFF')).toBeNull();
    expect(screen.getByRole('button', { name: 'See route anyway' })).toBeOnTheScreen();

    const { markers, routes } = useMapScene.getState();
    expect(markers[0]).toEqual({
      kind: MarkerKind.NearbyStation,
      id: 'pickup-1',
      at: PICKUP_AT,
      count: 1,
      ebikes: 1,
      tone: MarkerTone.Low,
    });
    expect(routes).toEqual([
      { id: 'walk-0', style: RouteStyle.Walk, state: RouteState.Active, points: [LOOP, PICKUP_AT] },
    ]);
  });

  test('a pickup and a dropoff warning show one banner each', async () => {
    trip.mockResolvedValue(
      liveTrip({ warnings: [SelectionWarning.FarPickup, SelectionWarning.LowAvailabilityDropoff] }),
    );
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('No bikes close by.')).toBeOnTheScreen());
    expect(screen.getByText('Few open docks near Work.')).toBeOnTheScreen();
    expect(screen.getByText('PICKUP')).toBeOnTheScreen();
    expect(screen.getByText('DROPOFF')).toBeOnTheScreen();
  });
});

describe('commute opened away from its start', () => {
  const METERS_PER_DEGREE_LAT = 111_320;
  const away = { lat: LOOP.lat - 3100 / METERS_PER_DEGREE_LAT, lng: LOOP.lng };

  beforeEach(() => {
    grantLocation(away);
    useCommutesStore.setState({
      commutes: [
        {
          id: 'c1',
          name: 'Home → Work',
          origin: { label: 'Home', detail: 'West Loop', ...LOOP },
          destination: { label: 'Work', detail: 'Navy Pier', ...NAVY_PIER },
          createdAt: '2026-11-27T12:00:00.000Z',
        },
      ],
    });
  });

  test('says the pickup is near Home and how far away the rider is', async () => {
    await renderResults(homeToWorkCommute());

    await waitFor(() => expect(screen.getByText('Pickup is near Home,')).toBeOnTheScreen());
    expect(screen.getByText("where this commute starts. You're 1.9 mi away.")).toBeOnTheScreen();
    expect(screen.getByText('Home → Work')).toBeOnTheScreen();
    expect(screen.getByText('· saved commute')).toBeOnTheScreen();
    expect(screen.getByText('PICKUP NEAR HOME')).toBeOnTheScreen();
    expect(screen.getByLabelText('pin')).toBeOnTheScreen();
    expect(screen.getByText('3 min walk from Home · updated 40 s ago')).toBeOnTheScreen();
    expect(screen.queryByText('2 min walk to Work · 0.1 mi')).toBeNull();
    expect(screen.getByRole('button', { name: 'See route from Home' })).toBeOnTheScreen();
    expect(useMapScene.getState().markers).toContainEqual({
      kind: MarkerKind.CommuteOrigin,
      id: 'origin',
      at: LOOP,
      label: "↓ You're 1.9 mi south",
    });
  });

  test('"Start from my location instead" keeps the commute and asks again from here', async () => {
    await renderResults(homeToWorkCommute());
    await waitFor(() => expect(screen.getByText('Pickup is near Home,')).toBeOnTheScreen());

    await fireEvent.press(screen.getByRole('button', { name: 'Start from my location instead' }));

    expect(useJourney.getState().request).toEqual({
      origin: { kind: OriginKind.CurrentLocation, label: 'My location', detail: null, ...away },
      destination: homeToWorkCommute().destination,
      commuteId: 'c1',
    });
    await waitFor(() => expect(trip).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('Pickup is near Home,')).toBeNull());
  });

  test('outside Chicago a saved commute offers the route without a GPS start', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    await renderResults(homeToWorkCommute());

    expect(await screen.findByRole('button', { name: /See route/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Start from my location instead' })).toBeNull();
  });

  test('within 400 m it reads like any other trip', async () => {
    grantLocation({ lat: LOOP.lat - 300 / METERS_PER_DEGREE_LAT, lng: LOOP.lng });
    await renderResults(homeToWorkCommute());

    await waitFor(() => expect(screen.getByText('3 min walk · 0.1 mi')).toBeOnTheScreen());
    expect(screen.queryByText('Pickup is near Home,')).toBeNull();
    expect(screen.getByRole('button', { name: 'See route' })).toBeOnTheScreen();
  });
});

describe('walk instead', () => {
  test('offers walking directions in Apple Maps or another destination', async () => {
    trip.mockResolvedValue(walkInsteadTrip());
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('Just walk — 4 min')).toBeOnTheScreen());
    expect(screen.getByText(/^0\.2 mi · arrive \d{1,2}:\d{2}/)).toBeOnTheScreen();
    expect(
      screen.getByText(
        "The best pickup and the best dropoff are the same station, so a bike wouldn't save you any time.",
      ),
    ).toBeOnTheScreen();
    expect(useMapScene.getState().routes).toEqual([
      { id: 'walk-0', style: RouteStyle.Walk, state: RouteState.Active, points: [LOOP, NAVY_PIER] },
    ]);

    await fireEvent.press(screen.getByRole('button', { name: 'Walk with Apple Maps' }));
    expect(Linking.openURL).toHaveBeenCalledWith(
      'https://maps.apple.com/directions?destination=41.891700%2C-87.608600&mode=walking',
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Pick another destination' }));
    expect(router.push).toHaveBeenCalledWith('/search');
  });
});

describe('outside the service area', () => {
  test('destination outside: search elsewhere or get Apple Maps directions', async () => {
    trip.mockResolvedValue(outsideTrip(TripOutcome.DestinationOutsideServiceArea));
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('No stations out there')).toBeOnTheScreen());
    expect(screen.getByText('Work · Navy Pier')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "This destination is outside the bike-share service area. There's no station within 0.9 mi of it, so there's nowhere to dock.",
      ),
    ).toBeOnTheScreen();
    expect(useMapScene.getState().camera).toMatchObject({
      kind: CameraKind.Fit,
      points: [LOOP, NAVY_PIER],
    });
    expect(useMapScene.getState().markers).toContainEqual({
      kind: MarkerKind.Destination,
      id: 'destination',
      at: NAVY_PIER,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Get directions in Apple Maps' }));
    expect(Linking.openURL).toHaveBeenCalledWith(
      'https://maps.apple.com/directions?destination=41.891700%2C-87.608600',
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Search somewhere else' }));
    expect(router.push).toHaveBeenCalledWith('/search');
  });

  test('origin outside: no stations near the start', async () => {
    denyLocation();
    trip.mockResolvedValue(outsideTrip(TripOutcome.OriginOutsideServiceArea));
    await renderResults({
      origin: {
        kind: OriginKind.Place,
        label: 'Oakbrook Center',
        detail: 'Oak Brook, IL',
        lat: 41.85,
        lng: -87.95,
      },
      destination: { label: 'Work', detail: 'Navy Pier', ...NAVY_PIER },
      commuteId: null,
    });

    await waitFor(() => expect(screen.getByText('No stations near your start')).toBeOnTheScreen());
    expect(screen.getByText('Oakbrook Center · Oak Brook, IL')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Your starting point is outside the bike-share service area. There's no station within 0.9 mi of it, so there's nowhere to pick up a bike.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Get directions in Apple Maps' }));
    expect(Linking.openURL).toHaveBeenCalledWith(
      'https://maps.apple.com/directions?source=41.850000%2C-87.950000&destination=41.891700%2C-87.608600',
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Search somewhere else' }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  test('an outside current location asks for another start', async () => {
    trip.mockResolvedValue(outsideTrip(TripOutcome.OriginOutsideServiceArea));
    await renderResults(fromMyLocation());
    await fireEvent.press(await screen.findByRole('button', { name: 'Search somewhere else' }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  test('a rider outside Chicago searches again with a start', async () => {
    grantLocation(OUTSIDE_CHICAGO);
    trip.mockResolvedValue(outsideTrip(TripOutcome.DestinationOutsideServiceArea));
    await renderResults(homeToWorkCommute());
    await fireEvent.press(await screen.findByRole('button', { name: 'Search somewhere else' }));
    expect(router.push).toHaveBeenCalledWith('/plan');
  });

  test('uses 1.5 km copy when distance units are set to metric', async () => {
    useSettings.setState({ distanceUnit: DistanceUnit.Metric });
    trip.mockResolvedValue(outsideTrip(TripOutcome.DestinationOutsideServiceArea));
    await renderResults(fromMyLocation());

    await waitFor(() =>
      expect(
        screen.getByText(
          "This destination is outside the bike-share service area. There's no station within 1.5 km of it, so there's nowhere to dock.",
        ),
      ).toBeOnTheScreen(),
    );
  });
});

describe('failures', () => {
  test('no usable station: explains and tries again', async () => {
    trip.mockRejectedValue(
      new ApiFailure(ApiFailureKind.NoUsableStation, 503, ApiErrorCode.NoUsableStation),
    );
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText('No bikes or docks right now')).toBeOnTheScreen());
    expect(
      screen.getByText(
        'Every station near this trip is empty, full, or offline. Try again in a few minutes.',
      ),
    ).toBeOnTheScreen();
    expect(useMapScene.getState().dimmed).toBe(false);

    trip.mockResolvedValue(liveTrip());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen());
  });

  test('an unreachable API dims the map and shows the server error card', async () => {
    trip.mockRejectedValue(new ApiFailure(ApiFailureKind.Offline, null, null));
    await renderResults(fromMyLocation());

    await waitFor(() => expect(screen.getByText("Can't reach ChiDock")).toBeOnTheScreen());
    expect(useMapScene.getState().dimmed).toBe(true);

    trip.mockResolvedValue(liveTrip());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen());
    expect(useMapScene.getState().dimmed).toBe(false);
  });
});

test('leaving results clears the scene', async () => {
  const view = await renderResults(fromMyLocation());
  await waitFor(() => expect(useMapScene.getState().markers).toHaveLength(3));

  await act(async () => view.unmount());

  expect(useMapScene.getState()).toMatchObject(EMPTY_SCENE);
});
