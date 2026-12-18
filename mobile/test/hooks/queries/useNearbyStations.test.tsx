import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { useApi } from '@/hooks/useApi';
import { useNearbyStations } from '@/hooks/queries/useNearbyStations';
import { StationMode } from '@/services/api/types';

jest.mock('@/hooks/useApi', () => ({ useApi: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));

const LOOP = { lat: 41.8781, lng: -87.6298 };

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
  const { result } = await renderHook(() => useNearbyStations({ lat: 41.87812, lng: -87.62981 }), {
    wrapper,
  });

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
