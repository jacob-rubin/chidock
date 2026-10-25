import { getApps, initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import type { onRequestAsyncHookHandler } from 'fastify';

import { ApiError, ErrorCode } from './errors.js';

export interface AppCheckVerifier {
  verify(token: string): Promise<boolean>;
}

/** The part of Firebase's `AppCheck` the verifier calls. */
export interface AppCheckTokenClient {
  verifyToken(token: string): Promise<unknown>;
}

export const APP_CHECK_HEADER_NAME = 'X-Firebase-AppCheck';
const APP_CHECK_HEADER = 'x-firebase-appcheck';

const FIREBASE_APP_NAME = 'chidock-api';

function firebaseAppCheck(projectId: string | undefined): AppCheckTokenClient {
  const app =
    getApps().find((a) => a.name === FIREBASE_APP_NAME) ??
    initializeApp({ projectId }, FIREBASE_APP_NAME);
  return getAppCheck(app);
}

export class FirebaseAppCheckVerifier implements AppCheckVerifier {
  constructor(
    private readonly projectId: string | undefined,
    private client?: AppCheckTokenClient,
  ) {}

  async verify(token: string): Promise<boolean> {
    this.client ??= firebaseAppCheck(this.projectId);
    try {
      await this.client.verifyToken(token);
      return true;
    } catch {
      return false;
    }
  }
}

export class AllowAllAppCheckVerifier implements AppCheckVerifier {
  verify(): Promise<boolean> {
    return Promise.resolve(true);
  }
}

/** The token is never logged. */
export function appCheckHook(
  verifier: AppCheckVerifier,
  enforced: boolean,
): onRequestAsyncHookHandler {
  return async (request) => {
    if (!enforced) return;
    const token = request.headers[APP_CHECK_HEADER];
    if (typeof token !== 'string' || token === '') {
      throw new ApiError(401, ErrorCode.AppCheckRequired, 'An App Check token is required');
    }
    if (!(await verifier.verify(token))) {
      throw new ApiError(401, ErrorCode.AppCheckInvalid, 'The App Check token is invalid');
    }
  };
}
