import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { OriginKind } from '@/types/journeyTypes';
import { useJourney } from '@/stores/journeyStore';
import { SaveCommuteForm } from '@/components/commute/SaveCommuteForm';
import { SaveCommuteSheet } from '@/screens/route/SaveCommuteSheet';
import { MAX_COMMUTES } from '@/constants/commuteLimits';
import { useCommutesStore } from '@/stores/commutesStore';
import type { Commute } from '@/types/commuteTypes';
import { fromMyLocation, LOOP, NAVY_PIER } from '@/test/fixtures/trip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
// jest-expo's native mock returns undefined from randomUUID.
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const onSaved = jest.fn();
const onCancel = jest.fn();

function existing(i: number): Commute {
  return {
    id: `c${i}`,
    name: `Commute ${i}`,
    origin: { label: 'Home', detail: null, ...LOOP },
    destination: { label: 'Work', detail: null, ...NAVY_PIER },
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
    );

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const [commute] = useCommutesStore.getState().commutes;
    expect(commute?.id).toEqual(expect.any(String));
    expect(commute).toMatchObject({
      name: 'Home → Work',
      origin: { label: 'Home', detail: null, ...LOOP },
      destination: { label: 'Work', detail: 'Navy Pier', ...NAVY_PIER },
    });
    expect(onSaved).toHaveBeenCalledWith(commute?.id);
  });

  test('a plain name keeps the place names: none for the current location', async () => {
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
    );
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Morning ride');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    expect(useCommutesStore.getState().commutes[0]).toMatchObject({
      origin: { label: 'Start' },
      destination: { label: 'Work' },
    });

    useCommutesStore.setState({ commutes: [] });
    const fromPlace = {
      ...fromMyLocation(),
      origin: { kind: OriginKind.Place, label: 'Union Station', detail: '225 S Canal St', ...LOOP },
    };
    await render(<SaveCommuteForm request={fromPlace} onSaved={onSaved} onCancel={onCancel} />);
    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Morning ride');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));
    expect(useCommutesStore.getState().commutes[0]).toMatchObject({
      origin: { label: 'Union Station', detail: '225 S Canal St' },
    });
  });

  test('at the limit it says so and does not save', async () => {
    useCommutesStore.setState({
      commutes: Array.from({ length: MAX_COMMUTES }, (_, i) => existing(i)),
    });
    await render(
      <SaveCommuteForm request={fromMyLocation()} onSaved={onSaved} onCancel={onCancel} />,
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
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('save-commute sheet', () => {
  test('saving marks the journey as a commute and closes the sheet', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />);

    await fireEvent.changeText(screen.getByLabelText('Commute name'), 'Home → Work');
    await fireEvent.press(screen.getByRole('button', { name: 'Save commute' }));

    const id = useCommutesStore.getState().commutes[0]?.id;
    expect(id).toEqual(expect.any(String));
    expect(useJourney.getState().request).toEqual({ ...fromMyLocation(), commuteId: id });
    expect(router.back).toHaveBeenCalled();
  });

  test('"Not now" closes the sheet without saving', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />);

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));

    expect(router.back).toHaveBeenCalled();
    expect(useCommutesStore.getState().commutes).toEqual([]);
    expect(useJourney.getState().request?.commuteId).toBeNull();
  });

  test('Save commute is solid on the glass sheet', async () => {
    useJourney.getState().setRequest(fromMyLocation());
    await render(<SaveCommuteSheet />);

    expect(screen.getByRole('button', { name: 'Save commute' }).props.buttonStyle).toBe(
      'borderedProminent',
    );
  });
});
