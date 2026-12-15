import * as functions from '@google-cloud/functions-framework';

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
  response.status((await refresh()) ? 204 : 500).end();
});
