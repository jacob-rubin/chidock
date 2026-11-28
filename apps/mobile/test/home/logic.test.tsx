import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { useApi } from '../../src/api/ApiProvider';
import { StationMode } from '../../src/api/types';
import { markerTone, summaryFor, useNearbyStations } from '../../src/home/logic';
import { MarkerTone } from '../../src/map/scene';

jest.mock('../../src/api/ApiProvider', () => ({ useApi: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

const LOOP = { lat: 41.8781, lng: -87.6298 };
// About 111 m north of the Loop per 0.001 degrees.
const near = (bikes: number, step = 1) => ({ lat: LOOP.lat + 0.0005 * step, lng: LOOP.lng, bikes });
const far = (bikes: number) => ({ lat: LOOP.lat + 0.01, lng: LOOP.lng, bikes });
const fresh = { ageSeconds: 43, stale: false };

describe('markerTone', () => {
  test.each([
    [5, 2, false, MarkerTone.Normal],
    [2, 2, false, MarkerTone.Normal],
    [1, 2, false, MarkerTone.Muted],
    [9, 2, true, MarkerTone.Muted],
  ])('%i bikes with minimum %i (stale %s) is %s', (bikes, minBikes, stale, tone) => {
    expect(markerTone({ bikes }, minBikes, stale)).toBe(tone);
  });
});

describe('summaryFor', () => {
  const nearbySubtitle = 'Within a 5-min walk · updated 40 s ago';

  test('counts stations within 400 m that meet the minimum', () => {
    const stations = [2, 5, 3, 8, 11, 14].map((bikes, i) => near(bikes, i));

    expect(
      summaryFor({
        stations: [...stations, far(20)],
        position: LOOP,
        minBikes: 2,
        snapshotAge: fresh,
      }),
    ).toEqual({ title: '6 stations with bikes nearby', subtitle: nearbySubtitle, showClock: true });
  });

  test('uses the singular for one station', () => {
    expect(
      summaryFor({
        stations: [near(1), near(5, 2)],
        position: LOOP,
        minBikes: 2,
        snapshotAge: fresh,
      }),
    ).toEqual({ title: '1 station with bikes nearby', subtitle: nearbySubtitle, showClock: true });
  });

  test('says none when nothing nearby meets the minimum', () => {
    expect(
      summaryFor({ stations: [near(1)], position: LOOP, minBikes: 2, snapshotAge: fresh }),
    ).toEqual({
      title: 'No stations with bikes nearby',
      subtitle: nearbySubtitle,
      showClock: true,
    });
  });

  test('explains gray counts when the data is stale', () => {
    expect(
      summaryFor({
        stations: [near(5)],
        position: LOOP,
        minBikes: 2,
        snapshotAge: { ageSeconds: 840, stale: true },
      }),
    ).toEqual({
      title: 'Counts shown in gray',
      subtitle: 'Check the dock before you rely on them',
      showClock: false,
    });
  });

  test('is hidden without a position or before any data', () => {
    expect(
      summaryFor({ stations: [near(5)], position: null, minBikes: 2, snapshotAge: fresh }),
    ).toBeNull();
    expect(summaryFor({ stations: [], position: LOOP, minBikes: 2, snapshotAge: null })).toBeNull();
  });
});

describe('useNearbyStations', () => {
  const nearbyStations = jest.fn();
  let client: QueryClient;

  function wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    jest.useFakeTimers();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    nearbyStations.mockReset().mockResolvedValue({
      stations: [],
      snapshot: { fetchedAt: '2026-11-27T12:00:00Z', ageSeconds: 10, stale: false },
    });
    jest.mocked(useApi).mockReturnValue({ nearbyStations } as unknown as ReturnType<typeof useApi>);
    jest.mocked(useIsFocused).mockReturnValue(true);
  });

  afterEach(() => {
    client.clear();
    jest.useRealTimers();
  });

  test('asks for up to 20 pickup stations with a bike around the center, rounded to about 100 m', async () => {
    const { result } = await renderHook(
      () => useNearbyStations({ lat: 41.87812, lng: -87.62981 }),
      {
        wrapper,
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(nearbyStations).toHaveBeenCalledWith({
      at: { lat: 41.878, lng: -87.63 },
      mode: StationMode.Pickup,
      min: 1,
      limit: 20,
    });
  });

  test('does not refetch for a move within the same rounded center', async () => {
    const { rerender } = await renderHook(
      ({ center }: { center: { lat: number; lng: number } }) => useNearbyStations(center),
      { wrapper, initialProps: { center: { lat: 41.87812, lng: -87.62981 } } },
    );
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(1));

    await rerender({ center: { lat: 41.87804, lng: -87.62996 } });
    expect(nearbyStations).toHaveBeenCalledTimes(1);
  });

  test('refreshes every 60 seconds while focused', async () => {
    await renderHook(() => useNearbyStations(LOOP), { wrapper });
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(1));

    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(2));
  });

  test('stops refreshing while another screen covers home', async () => {
    jest.mocked(useIsFocused).mockReturnValue(false);
    await renderHook(() => useNearbyStations(LOOP), { wrapper });
    await waitFor(() => expect(nearbyStations).toHaveBeenCalledTimes(1));

    await act(async () => {
      jest.advanceTimersByTime(120_000);
    });
    expect(nearbyStations).toHaveBeenCalledTimes(1);
  });
});
