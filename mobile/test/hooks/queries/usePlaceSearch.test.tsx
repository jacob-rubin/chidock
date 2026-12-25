import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';
import { api } from '@/services/api/client';

const LOOP = { lat: 41.8781, lng: -87.6298 };

let searchPlaces: jest.SpiedFunction<typeof api.searchPlaces>;
let client: QueryClient;

function wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  searchPlaces = jest.spyOn(api, 'searchPlaces').mockResolvedValue([]);
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

test('sends nothing under 2 characters', async () => {
  const { result } = await renderHook(() => usePlaceSearch(' U ', LOOP), { wrapper });

  expect(result.current.fetchStatus).toBe('idle');
  expect(searchPlaces).not.toHaveBeenCalled();
});

test('searches the trimmed query near a point rounded to about 100 m', async () => {
  const { result } = await renderHook(
    () => usePlaceSearch(' Union ', { lat: 41.87812, lng: -87.62981 }),
    { wrapper },
  );

  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(searchPlaces).toHaveBeenCalledWith({
    query: 'Union',
    near: { lat: 41.878, lng: -87.63 },
  });
});

test('reuses a result for 5 minutes', async () => {
  const first = await renderHook(() => usePlaceSearch('Union', LOOP), { wrapper });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  await first.unmount();

  const second = await renderHook(() => usePlaceSearch('Union', LOOP), { wrapper });
  await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
  expect(searchPlaces).toHaveBeenCalledTimes(1);
});

test('searches once, 300 ms after typing stops', async () => {
  jest.useFakeTimers();
  try {
    const { rerender } = await renderHook(
      ({ query }: { query: string }) => usePlaceSearch(query, LOOP),
      { wrapper, initialProps: { query: '' } },
    );

    await rerender({ query: 'Un' });
    await act(async () => jest.advanceTimersByTime(200));
    await rerender({ query: 'Uni' });
    await act(async () => jest.advanceTimersByTime(200));
    expect(searchPlaces).not.toHaveBeenCalled();

    await act(async () => jest.advanceTimersByTime(100));
    expect(searchPlaces).toHaveBeenCalledTimes(1);
    expect(searchPlaces).toHaveBeenCalledWith({ query: 'Uni', near: { lat: 41.878, lng: -87.63 } });
  } finally {
    jest.useRealTimers();
  }
});

test('preserves the complete ranked response until the query clears', async () => {
  const places = Array.from({ length: 6 }, (_, i) => ({
    id: null,
    name: `Park ${i}`,
    address: null,
    ...LOOP,
  }));
  searchPlaces.mockResolvedValue(places);
  const { result, rerender } = await renderHook(
    ({ query }: { query: string }) => usePlaceSearch(query, LOOP),
    {
      wrapper,
      initialProps: { query: 'Park' },
    },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data).toEqual(places);

  await rerender({ query: '' });
  expect(result.current.isEnabled).toBe(false);
});

test('disables stale results immediately while typing a new query', async () => {
  const { result, rerender } = await renderHook(
    ({ query }: { query: string }) => usePlaceSearch(query, LOOP),
    {
      wrapper,
      initialProps: { query: 'Park' },
    },
  );
  await rerender({ query: 'Station' });
  expect(result.current.isEnabled).toBe(false);
});

test('passes the rounded search bias to the API even outside Chicago', async () => {
  await renderHook(() => usePlaceSearch('Park', { lat: 55.68, lng: 12.57 }), { wrapper });
  await waitFor(() =>
    expect(searchPlaces).toHaveBeenCalledWith({
      query: 'Park',
      near: { lat: 55.68, lng: 12.57 },
    }),
  );
});
