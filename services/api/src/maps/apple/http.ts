import type { z } from 'zod';

import { MapsFailureReason, MapsUpstreamError } from '../types.js';
import { parseIssuePaths, readAppleError } from './diagnostics.js';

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

export async function statusErrorFromResponse(
  label: string,
  response: Response,
  secrets: readonly string[] = [],
): Promise<MapsUpstreamError> {
  return new MapsUpstreamError(
    `Apple Maps ${label} request failed (status ${response.status})`,
    MapsFailureReason.Status,
    response.status,
    await readAppleError(response, secrets),
  );
}

export async function parseBody<T extends z.ZodType>(
  response: Response,
  schema: T,
  label: string,
): Promise<z.output<T>> {
  return (await parseBodyWithRaw(response, schema, label)).data;
}

export async function parseBodyWithRaw<T extends z.ZodType>(
  response: Response,
  schema: T,
  label: string,
): Promise<{ data: z.output<T>; raw: unknown }> {
  const raw: unknown = await response.json().catch(() => undefined);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new MapsUpstreamError(
      `Apple Maps ${label} response was malformed`,
      MapsFailureReason.Malformed,
      response.status,
      {
        contentType: response.headers.get('content-type') ?? undefined,
        responseKeys:
          raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.keys(raw).sort() : [],
        parseIssuePaths: parseIssuePaths(parsed.error.issues),
      },
    );
  }
  return { data: parsed.data, raw };
}
