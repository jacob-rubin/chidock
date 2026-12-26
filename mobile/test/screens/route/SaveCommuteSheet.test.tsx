import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { api } from '@/services/api/client';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { router } from 'expo-router';
import { useJourney } from '@/stores/journeyStore';
import { SaveCommuteForm } from '@/components/commute/SaveCommuteForm';
import { SaveCommuteSheet } from '@/screens/route/SaveCommuteSheet';
import { MAX_COMMUTES } from '@/constants';
import { useCommutesStore } from '@/stores/commutesStore';
import { SavedPlaceKind } from '@/types/savedPlace';
import type { Commute } from '@/types/commuteTypes';
import { fromMyLocation, LOOP } from '@/test/fixtures/trip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
// jest-expo's native mock returns undefined from randomUUID.
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
function Queries({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

const onSaved = jest.fn();
const onCancel = jest.fn();

function existing(i: number): Commute {
  return {
    id: `c${i}`,
    name: `Commute ${i}`,
    origin: { kind: SavedPlaceKind.PlaceId, id: 'I-HOME' },
    destination: { kind: SavedPlaceKind.PlaceId, id: 'I-WORK' },
    createdAt: `2026-11-27T12:00:0${i % 10}.000Z`,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  useCommutesStore.setState({ commutes: [] });
  useJourney.getState().clear();
});

describe('SaveCommuteForm', () => {
  test('shows the design copy and saves only a valid name', async () => {
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
      { wrapper: Queries },
    );

    expect(screen.getByText('Save this trip as a commute')).toBeOnTheScreen();
    expect(screen.getByText('NAME')).toBeOnTheScreen();
    expect(screen.getByPlaceholderText('Home → Work')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Saves your start and destination. Stations are picked fresh from live data each time you tap it.',
      ),
    ).toBeOnTheScreen();
    const save = screen.getByRole('button', { name: 'Save commute' });
    expect(save).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'x'.repeat(41));
    expect(save).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Commute name'), '  ');
    expect(save).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    expect(save).toBeEnabled();
  });

  test('saves "Home → Work" from the current location', async () => {
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
      { wrapper: Queries },
    );

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const [commute] = useCommutesStore.getState().commutes;
    expect(commute?.id).toEqual(expect.any(String));
    expect(commute).toMatchObject({
      name: 'Home → Work',
      origin: { kind: SavedPlaceKind.OwnLocation, ...LOOP },
      destination: { kind: SavedPlaceKind.PlaceId, id: 'I-WORK' },
    });
    expect(onSaved).toHaveBeenCalledWith(commute?.id);
  });

  describe('with a street address', () => {
    const address = { id: null, name: '1 Main St', address: 'Chicago', ...LOOP };
    const request = {
      ...fromMyLocation(),
      destination: { label: '1 Main St', detail: 'Chicago', typed: '1 main st', ...LOOP },
    };
    const saveAs = async (name: string) => {
      await render(<SaveCommuteForm request={request} onSaved={onSaved} onCancel={onCancel} />, {
        wrapper: Queries,
      });
      await fireEvent.changeText(screen.getByLabelText('Commute name'), name);
      await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    };

    test('saves the typed words once they lead back to the same address', async () => {
      const searchPlaces = jest.spyOn(api, 'searchPlaces').mockResolvedValue([address]);
      await saveAs('Morning ride');

      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
      expect(searchPlaces).toHaveBeenCalledWith({ query: '1 main st', near: LOOP });
      expect(useCommutesStore.getState().commutes[0]?.destination).toEqual({
        kind: SavedPlaceKind.TypedAddress,
        text: '1 main st',
      });
    });

    test.each([
      ['another address comes first', [{ ...address, name: '1 Main Ave' }, address]],
      ['nothing is found', []],
    ])('asks for the full address when %s', async (_name, found) => {
      jest.spyOn(api, 'searchPlaces').mockResolvedValue(found);
      await saveAs('Morning ride');

      expect(
        await screen.findByText(
          "What you typed doesn't lead back to this address. Tap + on the map to add the commute, and type the full address.",
        ),
      ).toBeOnTheScreen();
      expect(onSaved).not.toHaveBeenCalled();
      expect(useCommutesStore.getState().commutes).toEqual([]);
    });

    test('says so when the address cannot be checked', async () => {
      jest
        .spyOn(api, 'searchPlaces')
        .mockRejectedValue(new ApiFailure(ApiFailureKind.Offline, null, null));
      await saveAs('Morning ride');

      expect(
        await screen.findByText("Couldn't check the address. Check your connection and try again."),
      ).toBeOnTheScreen();
      expect(onSaved).not.toHaveBeenCalled();
    });
  });

  test('at the limit it says so and does not save', async () => {
    useCommutesStore.setState({
      commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => existing(i)),
    });
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
      { wrapper: Queries },
    );

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    expect(screen.getByText('You can save up to 10 commutes.')).toBeOnTheScreen();
    expect(onSaved).not.toHaveBeenCalled();
    expect(useCommutesStore.getState().commutes).toHaveLength(MAX_COMMUTES);
  });

  test('"Not now" cancels', async () => {
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
      { wrapper: Queries },
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('save-commute sheet', () => {
  test('saving marks the journey as a commute and closes the sheet', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />, { wrapper: Queries });

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const id = useCommutesStore.getState().commutes[0]?.id;
    expect(id).toEqual(expect.any(String));
    expect(useJourney.getState().request).toEqual({ ...fromMyLocation(), commuteId: id });
    expect(router.back).toHaveBeenCalled();
  });

  test('"Not now" closes the sheet without saving', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />, { wrapper: Queries });

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

    expect(router.back).toHaveBeenCalled();
    expect(useCommutesStore.getState().commutes).toEqual([]);
    expect(useJourney.getState().request?.commuteId).toBeNull();
  });

  test('Save commute is solid on the glass sheet', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />, { wrapper: Queries });

    expect(screen.getByRole('button', { name: 'Save commute' }).props.buttonStyle).toBe(
      'borderedProminent',
    );
  });
});
