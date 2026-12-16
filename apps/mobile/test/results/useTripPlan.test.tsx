import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { useApi } from '../../src/api/ApiProvider';
import type { JourneyRequest } from '../../src/journey/journey';
import { useTripPlan } from '../../src/results/useTripPlan';
import { useSelectedTrip } from '../../src/route/selectedTrip';
import { fromMyLocation, NAVY_PIER, okTrip } from './fixtures';

jest.mock('../../src/api/ApiProvider', () => ({ useApi: jest.fn() }));

const trip = jest.fn();
let client: QueryClient;

function wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function renderPlan(request: JourneyRequest, minBikes = 2, minDocks = 3) {
  return renderHook(
    (props: { request: JourneyRequest; minBikes: number; minDocks: number }) =>
      useTripPlan(props.request, props.minBikes, props.minDocks),
    { wrapper, initialProps: { request, minBikes, minDocks } },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  trip.mockResolvedValue(okTrip());
  jest.mocked(useApi).mockReturnValue({ trip } as unknown as ReturnType<typeof useApi>);
});

afterEach(() => client.clear());

describe('useTripPlan', () => {
  test('asks for one trip with coordinates rounded to 5 decimals and the minimums', async () => {
    const { result } = await renderPlan(fromMyLocation({ lat: 41.878123456, lng: -87.629876543 }));

    await waitFor(() => expect(result.current.data).toEqual(okTrip()));
    expect(trip).toHaveBeenCalledTimes(1);
    expect(trip).toHaveBeenCalledWith({
      from: { lat: 41.87812, lng: -87.62988 },
      to: NAVY_PIER,
      minBikes: 2,
      minDocks: 3,
    });
  });

  test('reuses the answer for the same trip and does not refetch on focus', async () => {
    const first = await renderPlan(fromMyLocation());
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    await first.unmount();

    const second = await renderPlan(fromMyLocation({ lat: 41.878100001, lng: -87.6298 }));
    expect(second.result.current.data).toEqual(okTrip());
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    expect(trip).toHaveBeenCalledTimes(1);
  });

  test('a new minimum asks again', async () => {
    const { result, rerender } = await renderPlan(fromMyLocation());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await rerender({ request: fromMyLocation(), minBikes: 5, minDocks: 3 });

    await waitFor(() => expect(trip).toHaveBeenCalledTimes(2));
    expect(trip).toHaveBeenLastCalledWith(expect.objectContaining({ minBikes: 5 }));
  });
});

describe('useSelectedTrip', () => {
  test('holds the trip chosen with "See route" until cleared', () => {
    const selected = {
      request: fromMyLocation(),
      trip: okTrip(),
      minBikes: 2,
      minDocks: 3,
      plannedAt: new Date('2026-11-26T14:32:00Z'),
    };

    useSelectedTrip.getState().select(selected);
    expect(useSelectedTrip.getState().selected).toEqual(selected);

    useSelectedTrip.getState().clear();
    expect(useSelectedTrip.getState().selected).toBeNull();
  });
});
