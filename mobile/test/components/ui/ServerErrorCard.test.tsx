import { fireEvent, render, screen } from '@testing-library/react-native';
import { ApiFailure, ApiFailureKind } from '@/services/api/errors';
import { failureCopy, ServerErrorCard } from '@/components/ui/ServerErrorCard';

const unreachable = {
  title: "Can't reach ChiDock",
  body: 'Live station data needs a connection. Check your signal or Wi-Fi and try again.',
};

describe('failureCopy', () => {
  test.each([
    ApiFailureKind.Offline,
    ApiFailureKind.Timeout,
    ApiFailureKind.Unavailable,
    ApiFailureKind.NotFound,
    ApiFailureKind.Validation,
    ApiFailureKind.NoUsableStation,
  ])('%s uses the unreachable copy', (kind) => {
    expect(failureCopy(kind)).toEqual(unreachable);
  });

  test('rate limiting asks the rider to wait', () => {
    expect(failureCopy(ApiFailureKind.RateLimited)).toEqual({
      title: 'Too many requests',
      body: 'ChiDock is getting a lot of requests from your network. Try again in a minute.',
    });
  });

  test('App Check failures ask the rider to update', () => {
    expect(failureCopy(ApiFailureKind.AppCheck)).toEqual({
      title: "Can't verify this app",
      body: "ChiDock couldn't confirm this is the official app. Update to the latest version and try again.",
    });
  });
});

describe('ServerErrorCard', () => {
  test('shows the copy for the failure and retries on press', async () => {
    const onRetry = jest.fn();
    await render(
      <ServerErrorCard
        failure={new ApiFailure(ApiFailureKind.Offline, null, null)}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText(unreachable.title)).toBeTruthy();
    expect(screen.getByText(unreachable.body)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('uses the App Check copy for App Check failures', async () => {
    await render(
      <ServerErrorCard
        failure={new ApiFailure(ApiFailureKind.AppCheck, 401, null)}
        onRetry={() => undefined}
      />,
    );

    expect(screen.getByText("Can't verify this app")).toBeTruthy();
  });

  test('disables the button while retrying', async () => {
    const onRetry = jest.fn();
    await render(
      <ServerErrorCard
        failure={new ApiFailure(ApiFailureKind.Timeout, null, null)}
        onRetry={onRetry}
        retrying
      />,
    );

    const button = screen.getByRole('button', { name: 'Trying…' });
    await fireEvent.press(button);
    expect(onRetry).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
