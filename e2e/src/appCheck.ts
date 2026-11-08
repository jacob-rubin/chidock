import { mintAppCheckToken } from '../../services/api/scripts/smoke/appCheck.js';
import type { AppCheckConfig } from './config.js';
import { E2eFailure, FailureCode } from './failure.js';

export type MintAppCheckToken = (config: AppCheckConfig) => Promise<string>;

/** Mints one token per suite file and keeps it in memory only; SDK errors are replaced by a code. */
export function createAppCheckTokenProvider(
  config: AppCheckConfig,
  mint: MintAppCheckToken = (mintConfig) => mintAppCheckToken(mintConfig),
): () => Promise<string> {
  let token: Promise<string> | undefined;
  return () => {
    token ??= mint(config).catch(() => {
      throw new E2eFailure(FailureCode.TokenMintFailed);
    });
    return token;
  };
}
