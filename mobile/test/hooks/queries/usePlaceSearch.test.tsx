import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { useApi } from '@/hooks/useApi';
import { usePlaceSearch } from '@/hooks/queries/usePlaceSearch';

jest.mock('@/hooks/useApi', () => ({ useApi: jest.fn() }));

const LOOP = { lat: 41.8781, lng: -87.6298 };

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
