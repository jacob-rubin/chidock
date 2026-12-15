import * as functions from '@google-cloud/functions-framework';

import { refreshOnce } from './refresh.js';

/** Cloud Scheduler's only call: POST / runs one refresh. The request itself is never logged. */
export function createRefreshHandler(
  run: () => Promise<boolean> = refreshOnce,
): functions.HttpFunction {
  return async (request, response) => {
    if (request.path !== '/') {
      response.status(404).end();
      return;
    }
    if (request.method !== 'POST') {
      response.set('Allow', 'POST').status(405).end();
      return;
    }
    response.status((await run()) ? 204 : 500).end();
  };
}

functions.http('refresh', createRefreshHandler());
