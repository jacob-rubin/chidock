import {
  deleteApp,
  initializeApp,
  type AppOptions,
  type Credential,
  type GoogleOAuthAccessToken,
} from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { GoogleAuth } from 'google-auth-library';

import type { AppCheckMintConfig } from './config.js';

const CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const SMOKE_APP_NAME = 'chidock-smoke';

/**
 * Federated tokens can expire sooner than Firebase would assume, so Firebase asks again after a
 * minute and the Google client refreshes when needed.
 */
export const ACCESS_TOKEN_CACHE_SECONDS = 60;

export interface AccessTokenSource {
  getAccessToken(): Promise<{ token?: string | null }>;
}

/**
 * Firebase Admin cannot read the auth action's external-account credential file, so it gets
 * this adapter over google-auth-library instead.
 */
export class GoogleAuthCredential implements Credential {
  constructor(private readonly source: AccessTokenSource) {}

  async getAccessToken(): Promise<GoogleOAuthAccessToken> {
    const { token } = await this.source.getAccessToken();
    if (!token) throw new Error('Google Auth returned an empty access token');
    return { access_token: token, expires_in: ACCESS_TOKEN_CACHE_SECONDS };
  }
}

export async function createGoogleAuthCredential(): Promise<GoogleAuthCredential> {
  const client = await new GoogleAuth({ scopes: [CLOUD_PLATFORM_SCOPE] }).getClient();
  return new GoogleAuthCredential(client);
}

/**
 * Without a private key, an explicit serviceAccountId makes Firebase Admin sign App Check custom
 * tokens through the IAM signBlob API as that account.
 */
export function smokeFirebaseAppOptions(
  credential: Credential,
  config: AppCheckMintConfig,
): AppOptions {
  return { credential, projectId: config.projectId, serviceAccountId: config.serviceAccount };
}

export interface AppCheckTokenFactory {
  createToken(appId: string): Promise<{ token: string }>;
}

export interface MintDeps {
  createCredential?: () => Promise<Credential>;
  /** Runs the callback with an App Check client for the options, then releases it. */
  withAppCheck?: <T>(
    options: AppOptions,
    use: (appCheck: AppCheckTokenFactory) => Promise<T>,
  ) => Promise<T>;
}

async function withFirebaseAppCheck<T>(
  options: AppOptions,
  use: (appCheck: AppCheckTokenFactory) => Promise<T>,
): Promise<T> {
  const app = initializeApp(options, SMOKE_APP_NAME);
  try {
    return await use(getAppCheck(app));
  } finally {
    await deleteApp(app);
  }
}

export async function mintAppCheckToken(
  config: AppCheckMintConfig,
  deps: MintDeps = {},
): Promise<string> {
  const credential = await (deps.createCredential ?? createGoogleAuthCredential)();
  const withAppCheck = deps.withAppCheck ?? withFirebaseAppCheck;
  const { token } = await withAppCheck(smokeFirebaseAppOptions(credential, config), (appCheck) =>
    appCheck.createToken(config.appId),
  );
  if (!token) throw new Error('Firebase returned an empty App Check token');
  return token;
}
