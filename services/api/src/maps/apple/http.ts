import type { z } from 'zod';

import { MapsFailureReason, MapsUpstreamError } from '../types.js';

export const APPLE_MAPS_BASE_URL = 'https://maps-api.apple.com';
export const DEFAULT_TIMEOUT_MS = 5000;

export interface AppleRequest {
  path: string;
  params?: Record<string, string>;
  bearer: string;
  timeoutMs: number;
  /** Names the call in error messages, e.g. "search". */
  label: string;
}

/** Apple documents comma-separated coordinates; keep those commas unencoded. */
export function appleQuery(params: Record<string, string> = {}): string {
  return Object.entries(params)
    .map(
      ([name, value]) =>
        `${encodeURIComponent(name)}=${encodeURIComponent(value).replaceAll('%2C', ',')}`,
    )
    .join('&');
}

/** Network failures and timeouts become MapsUpstreamError without the URL or the cause. */
export async function appleGet({
  path,
  params,
  bearer,
  timeoutMs,
  label,
}: AppleRequest): Promise<Response> {
  const url = new URL(path, APPLE_MAPS_BASE_URL);
  url.search = appleQuery(params);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${bearer}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new MapsUpstreamError(`Apple Maps ${label} request failed`, MapsFailureReason.Network);
  }
}

export function statusError(label: string, status: number): MapsUpstreamError {
  return new MapsUpstreamError(
    `Apple Maps ${label} request failed (status ${status})`,
    MapsFailureReason.Status,
    status,
  );
}

export async function parseBody<T extends z.ZodType>(
  response: Response,
  schema: T,
  label: string,
): Promise<z.output<T>> {
  const body: unknown = await response.json().catch(() => undefined);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new MapsUpstreamError(
      `Apple Maps ${label} response was malformed`,
      MapsFailureReason.Malformed,
      response.status,
    );
  }
  return parsed.data;
}
