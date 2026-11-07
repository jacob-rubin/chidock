import {
  deleteApp,
  initializeApp,
  type AppOptions,
  type Credential,
  type GoogleOAuthAccessToken,
} from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { GoogleAuth, Impersonated } from 'google-auth-library';

import type { AppCheckMintConfig } from './config.js';

const CLOUD_PLATFORM_SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const SMOKE_APP_NAME = 'chidock-smoke';
// Longer than google-auth-library's five-minute early refresh, so one signer token is reused.
const SIGNER_TOKEN_LIFETIME_SECONDS = 600;

// Firebase Admin caches tokens by expires_in; a short value makes it ask the Google client, which refreshes as needed.
export const ACCESS_TOKEN_CACHE_SECONDS = 60;

export interface AccessTokenSource {
  getAccessToken(): Promise<{ token?: string | null }>;
}

// Firebase Admin cannot read the auth action's external-account credentials file or impersonate.
export class GoogleAuthCredential implements Credential {
  constructor(private readonly source: AccessTokenSource) {}

  async getAccessToken(): Promise<GoogleOAuthAccessToken> {
    const { token } = await this.source.getAccessToken();
    if (!token) throw new Error('Google Auth returned an empty access token');
    return { access_token: token, expires_in: ACCESS_TOKEN_CACHE_SECONDS };
  }
}

export interface ImpersonationRequest {
  targetPrincipal: string;
  targetScopes: string[];
  lifetime: number;
}

export interface SignerCredentialDeps {
  impersonate?: (request: ImpersonationRequest) => Promise<AccessTokenSource>;
}

async function impersonateFromAdc(request: ImpersonationRequest): Promise<AccessTokenSource> {
  const sourceClient = await new GoogleAuth({ scopes: [CLOUD_PLATFORM_SCOPE] }).getClient();
  return new Impersonated({ sourceClient, delegates: [], ...request });
}

// App Check exchanges only custom tokens from an account in the app's project, so act as that account.
export async function createSignerCredential(
  serviceAccount: string,
  deps: SignerCredentialDeps = {},
): Promise<GoogleAuthCredential> {
  const impersonate = deps.impersonate ?? impersonateFromAdc;
  const source = await impersonate({
    targetPrincipal: serviceAccount,
    targetScopes: [CLOUD_PLATFORM_SCOPE],
    lifetime: SIGNER_TOKEN_LIFETIME_SECONDS,
  });
  return new GoogleAuthCredential(source);
}

// With no private key, serviceAccountId makes Firebase Admin sign tokens through IAM signBlob.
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
  createCredential?: (config: AppCheckMintConfig) => Promise<Credential>;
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
  const createCredential =
    deps.createCredential ??
    ((mint: AppCheckMintConfig) => createSignerCredential(mint.serviceAccount));
  const credential = await createCredential(config);
  const withAppCheck = deps.withAppCheck ?? withFirebaseAppCheck;
  const { token } = await withAppCheck(smokeFirebaseAppOptions(credential, config), (appCheck) =>
    appCheck.createToken(config.appId),
  );
  if (!token) throw new Error('Firebase returned an empty App Check token');
  return token;
}
