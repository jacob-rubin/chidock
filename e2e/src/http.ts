import { E2eFailure, FailureCode, ensure } from './failure.js';
import { errorCode } from './shapes.js';

export const APP_CHECK_HEADER = 'X-Firebase-AppCheck';
export const DEFAULT_TIMEOUT_MS = 10_000;

export interface ApiResponse {
  status: number;
  contentType: string | null;
  body: unknown;
}

export interface GetOptions {
  query?: Record<string, string>;
  appCheck?: boolean;
  timeoutMs?: number;
}

export interface ApiClient {
  get(path: string, options?: GetOptions): Promise<ApiResponse>;
}

export interface ApiClientOptions {
  baseUrl: URL;
  fetch: typeof fetch;
  appCheckToken: () => Promise<string>;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
}

/** Errors carry only a static code: fetch errors can include the URL, query, or headers. */
export function createApiClient({ baseUrl, fetch, appCheckToken }: ApiClientOptions): ApiClient {
  return {
    async get(path, { query = {}, appCheck = true, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
      const url = new URL(path, baseUrl);
      for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
      const headers: Record<string, string> = appCheck
        ? { [APP_CHECK_HEADER]: await appCheckToken() }
        : {};

      let response: Response;
      try {
        response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      } catch (error) {
        throw new E2eFailure(
          isTimeout(error) ? FailureCode.RequestTimeout : FailureCode.RequestFailed,
        );
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch (error) {
        if (isTimeout(error)) throw new E2eFailure(FailureCode.RequestTimeout);
        body = undefined;
      }
      return { status: response.status, contentType: response.headers.get('content-type'), body };
    },
  };
}

export function expectStatus(response: ApiResponse, status: number): void {
  ensure(response.status === status, FailureCode.UnexpectedStatus);
}

export function expectError(response: ApiResponse, status: number, code: string): void {
  expectStatus(response, status);
  ensure(errorCode(response.body) === code, FailureCode.UnexpectedErrorCode);
}
