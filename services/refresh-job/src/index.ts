import * as functions from '@google-cloud/functions-framework';
import { Severity, log } from '@chidock/shared/log';

import { refresh } from './refresh.js';

/** Cloud Scheduler's only call: POST / runs one refresh. The request itself is never logged. */
functions.http('refresh', async (request, response) => {
  if (request.path !== '/') {
    response.status(404).end();
    return;
  }
  if (request.method !== 'POST') {
    response.set('Allow', 'POST').status(405).end();
    return;
  }
  try {
    await refresh();
    response.status(204).end();
  } catch (error) {
    log(Severity.Error, error instanceof Error ? error.message : String(error), {
      event: 'refresh_failed',
    });
    response.status(500).end();
  }
});

/** `pnpm job:run` starts this file directly for one refresh; a failure goes uncaught and exits nonzero. */
if (import.meta.main) await refresh();
