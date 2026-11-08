import { describe, expect, it, vi } from 'vitest';

import { createAppCheckTokenProvider } from '../../src/appCheck.js';
import type { AppCheckConfig } from '../../src/config.js';
import { E2eFailure, FailureCode } from '../../src/failure.js';
import { caught, expectNoLeaks } from './helpers.js';

const CONFIG: AppCheckConfig = {
  appId: '1:123456789:ios:abcdef',
  projectId: 'chidock-dev-0a1b',
  serviceAccount: 'appcheck-smoke@chidock-dev-0a1b.iam.gserviceaccount.com',
};

describe('createAppCheckTokenProvider', () => {
  it('mints one token and reuses it', async () => {
    const mint = vi.fn(async () => 'TOKEN-SENTINEL-1234');
    const token = createAppCheckTokenProvider(CONFIG, mint);

    expect(await token()).toBe('TOKEN-SENTINEL-1234');
    expect(await token()).toBe('TOKEN-SENTINEL-1234');
    expect(mint).toHaveBeenCalledTimes(1);
    expect(mint).toHaveBeenCalledWith(CONFIG);
  });

  it('wraps mint errors without their text', async () => {
    const mint = vi.fn(async () => {
      throw new Error(
        'signBlob denied for TOKEN-SENTINEL-1234 at https://chidock-api.example.run.app/v1/trip?from=41.8781,-87.6298',
      );
    });
    const error = await caught(createAppCheckTokenProvider(CONFIG, mint)());

    expect(error).toBeInstanceOf(E2eFailure);
    expect(error.message).toBe(FailureCode.TokenMintFailed);
    expect(error.cause).toBeUndefined();
    expectNoLeaks(`${error.message} ${error.stack}`);
  });
});
