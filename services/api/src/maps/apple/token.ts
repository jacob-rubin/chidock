import { SignJWT, importPKCS8, type CryptoKey } from 'jose';
import { z } from 'zod';

import { MapsUpstreamError } from '../types.js';
import { DEFAULT_TIMEOUT_MS, appleGet, parseBody, statusError } from './http.js';

const JWT_LIFETIME_SECONDS = 30 * 60;
/** Refresh early so a token never expires mid-request. */
const REFRESH_MARGIN_SECONDS = 60;
const LABEL = 'token';

const TokenResponseSchema = z.object({
  accessToken: z.string().min(1),
  expiresInSeconds: z.number().positive(),
});

export interface AppleTokenManagerOptions {
  teamId: string;
  keyId: string;
  loadPrivateKey: () => Promise<string>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

interface CachedToken {
  accessToken: string;
  refreshAtMs: number;
}

/** Signs a developer JWT with the .p8 key and exchanges it for a Maps access token. */
export class AppleTokenManager {
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;
  private readonly timeoutMs: number;
  private cached: CachedToken | undefined;
  private inFlight: Promise<string> | undefined;
  private key: Promise<CryptoKey> | undefined;

  constructor(private readonly options: AppleTokenManagerOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? (() => new Date());
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  getAccessToken(): Promise<string> {
    if (this.cached && this.now().getTime() < this.cached.refreshAtMs) {
      return Promise.resolve(this.cached.accessToken);
    }
    this.inFlight ??= this.refresh().finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  invalidate(): void {
    this.cached = undefined;
  }

  private async refresh(): Promise<string> {
    const issuedAtMs = this.now().getTime();
    const iat = Math.floor(issuedAtMs / 1000);
    const jwt = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: this.options.keyId, typ: 'JWT' })
      .setIssuer(this.options.teamId)
      .setIssuedAt(iat)
      .setExpirationTime(iat + JWT_LIFETIME_SECONDS)
      .sign(await this.privateKey());

    const response = await appleGet({
      fetchImpl: this.fetchImpl,
      path: '/v1/token',
      bearer: jwt,
      timeoutMs: this.timeoutMs,
      label: LABEL,
    });
    if (!response.ok) throw statusError(LABEL, response.status);
    const { accessToken, expiresInSeconds } = await parseBody(response, TokenResponseSchema, LABEL);
    this.cached = {
      accessToken,
      refreshAtMs: issuedAtMs + (expiresInSeconds - REFRESH_MARGIN_SECONDS) * 1000,
    };
    return accessToken;
  }

  private privateKey(): Promise<CryptoKey> {
    this.key ??= this.options
      .loadPrivateKey()
      .then((pem) => importPKCS8(pem, 'ES256'))
      .catch(() => {
        this.key = undefined;
        throw new MapsUpstreamError('Apple Maps private key unavailable');
      });
    return this.key;
  }
}
