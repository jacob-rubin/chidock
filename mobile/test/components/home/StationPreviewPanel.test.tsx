import { fireEvent, render, screen } from '@testing-library/react-native';
import { StationPreviewPanel } from '@/components/home/StationPreviewPanel';
import type { Station } from '@/services/api/types';

const station: Station = {
  id: 's0',
  name: 'Clinton St & Monroe St',
  lat: 41.8807,
  lng: -87.6412,
  capacity: 19,
  bikes: 0,
  ebikes: 0,
  docks: 19,
  renting: true,
  returning: true,
  lastReportedAt: '2026-11-27T12:00:00Z',
};

test('shows the station name and classic, e-bike, and dock counts, including zeros', async () => {
  await render(<StationPreviewPanel station={station} onClose={() => undefined} />);

  expect(screen.getByText('Clinton St & Monroe St')).toBeOnTheScreen();
  expect(screen.getByLabelText('0 classic')).toBeOnTheScreen();
  expect(screen.getByLabelText('0 e-bike')).toBeOnTheScreen();
  expect(screen.getByLabelText('19 open docks')).toBeOnTheScreen();
});

test('Close calls onClose', async () => {
  const onClose = jest.fn();
  await render(<StationPreviewPanel station={station} onClose={onClose} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

  expect(onClose).toHaveBeenCalledTimes(1);
});
