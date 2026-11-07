import type { AppOptions, Credential } from 'firebase-admin/app';
import { describe, expect, it, vi } from 'vitest';

import {
  createSignerCredential,
  GoogleAuthCredential,
  mintAppCheckToken,
  smokeFirebaseAppOptions,
  type MintDeps,
  type SignerCredentialDeps,
} from '../../scripts/smoke/appCheck.js';
import { MINT_CONFIG } from './fixtures.js';

function source(token: string | null | undefined) {
  return { getAccessToken: vi.fn(() => Promise.resolve({ token })) };
}

describe('GoogleAuthCredential', () => {
  it('maps the Google Auth token to a Firebase access token with a short cache lifetime', async () => {
    const tokens = source('ya29.federated-token');

    await expect(new GoogleAuthCredential(tokens).getAccessToken()).resolves.toEqual({
      access_token: 'ya29.federated-token',
      expires_in: 60,
    });
  });

  it('asks the Google Auth client on every call so it can refresh the token', async () => {
    const tokens = source('ya29.federated-token');
    const credential = new GoogleAuthCredential(tokens);

    await credential.getAccessToken();
    await credential.getAccessToken();

    expect(tokens.getAccessToken).toHaveBeenCalledTimes(2);
  });

  it.each([null, undefined, ''])('rejects an empty access token (%s)', async (token) => {
    await expect(new GoogleAuthCredential(source(token)).getAccessToken()).rejects.toThrow(
      'Google Auth returned an empty access token',
    );
  });
});

describe('smokeFirebaseAppOptions', () => {
  it('uses the explicit credential, project, and signing service account', () => {
    const credential: Credential = new GoogleAuthCredential(source('t'));

    expect(smokeFirebaseAppOptions(credential, MINT_CONFIG)).toEqual({
      credential,
      projectId: 'chidock-dev-1a2b',
      serviceAccountId: 'appcheck-smoke@chidock-dev-1a2b.iam.gserviceaccount.com',
    });
  });
});

describe('createSignerCredential', () => {
  it('impersonates the signing account so signing and the exchange both run as it', async () => {
    const impersonate = vi.fn<NonNullable<SignerCredentialDeps['impersonate']>>(() =>
      Promise.resolve(source('ya29.signer-token')),
    );

    const credential = await createSignerCredential(MINT_CONFIG.serviceAccount, { impersonate });

    expect(impersonate).toHaveBeenCalledExactlyOnceWith({
      targetPrincipal: 'appcheck-smoke@chidock-dev-1a2b.iam.gserviceaccount.com',
      targetScopes: ['https://www.googleapis.com/auth/cloud-platform'],
      lifetime: 600,
    });
    await expect(credential.getAccessToken()).resolves.toEqual({
      access_token: 'ya29.signer-token',
      expires_in: 60,
    });
  });
});

describe('mintAppCheckToken', () => {
  it('mints a token for the app ID with the explicit signing account', async () => {
    const credential: Credential = new GoogleAuthCredential(source('t'));
    const createCredential = vi.fn(() => Promise.resolve(credential));
    const createToken = vi.fn(() =>
      Promise.resolve({ token: 'app-check-token', ttlMillis: 3600000 }),
    );
    const seen: AppOptions[] = [];
    const withAppCheck: MintDeps['withAppCheck'] = (options, use) => {
      seen.push(options);
      return use({ createToken });
    };

    await expect(
      mintAppCheckToken(MINT_CONFIG, {
        createCredential,
        withAppCheck,
      }),
    ).resolves.toBe('app-check-token');
    expect(createCredential).toHaveBeenCalledExactlyOnceWith(MINT_CONFIG);
    expect(seen).toEqual([smokeFirebaseAppOptions(credential, MINT_CONFIG)]);
    expect(createToken).toHaveBeenCalledWith('1:123456789:ios:abcdef');
  });

  it('rejects an empty App Check token', async () => {
    const withAppCheck: MintDeps['withAppCheck'] = (_options, use) =>
      use({ createToken: () => Promise.resolve({ token: '' }) });

    await expect(
      mintAppCheckToken(MINT_CONFIG, {
        createCredential: () => Promise.resolve(new GoogleAuthCredential(source('t'))),
        withAppCheck,
      }),
    ).rejects.toThrow('Firebase returned an empty App Check token');
  });
});
