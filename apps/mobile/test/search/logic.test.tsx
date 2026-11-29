import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { useApi } from '../../src/api/ApiProvider';
import { matchSavedPlaces } from '../../src/search/logic';
import { useDebouncedValue } from '../../src/search/useDebouncedValue';
import { usePlaceSearch } from '../../src/search/usePlaceSearch';
import type { SavedPlace } from '../../src/storage/types';

jest.mock('../../src/api/ApiProvider', () => ({ useApi: jest.fn() }));

const LOOP = { lat: 41.8781, lng: -87.6298 };

const home: SavedPlace = { label: 'Home', detail: 'West Loop', lat: 41.8826, lng: -87.6476 };
const work: SavedPlace = { label: 'Work', detail: 'River North', lat: 41.8925, lng: -87.6341 };
const gym: SavedPlace = { label: 'Gym', detail: null, lat: 41.9, lng: -87.64 };

describe('matchSavedPlaces', () => {
  test('lists every saved place for an empty query', () => {
    expect(matchSavedPlaces([home, work, gym], '  ')).toEqual([home, work, gym]);
  });

  test('matches the label or detail, ignoring case', () => {
    expect(matchSavedPlaces([home, work, gym], 'wor')).toEqual([work]);
    expect(matchSavedPlaces([home, work, gym], 'north')).toEqual([work]);
    expect(matchSavedPlaces([home, work, gym], 'Union')).toEqual([]);
  });
});

describe('useDebouncedValue', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('settles on the latest value once it stops changing for the delay', async () => {
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: 'U' } },
    );
    expect(result.current).toBe('U');

    await rerender({ value: 'Un' });
    await act(async () => jest.advanceTimersByTime(200));
    await rerender({ value: 'Uni' });
    await act(async () => jest.advanceTimersByTime(200));
    expect(result.current).toBe('U');

    await act(async () => jest.advanceTimersByTime(100));
    expect(result.current).toBe('Uni');
  });
});

describe('usePlaceSearch', () => {
  const searchPlaces = jest.fn();
  let client: QueryClient;

  function wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    searchPlaces.mockReset().mockResolvedValue([]);
    jest.mocked(useApi).mockReturnValue({ searchPlaces } as unknown as ReturnType<typeof useApi>);
  });

  afterEach(() => client.clear());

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
});
