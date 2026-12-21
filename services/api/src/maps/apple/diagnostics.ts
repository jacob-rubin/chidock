import { inChicagoArea } from '../placeSearch.js';

const MAX_LOG_TEXT = 300;
const COORDINATE_TEXT = /-?\d{1,3}\.\d+(?:\s*,\s*-?\d{1,3}\.\d+)*/g;
const URL_TEXT = /https?:\/\/\S+/gi;

const SAFE_PARAM_VALUES = [
  'lang',
  'limitToCountries',
  'searchRegionPriority',
  'transportType',
] as const;

export interface AppleRequestDiagnostics {
  paramNames: string[];
  hasSearchRegion: boolean;
  hasSearchLocation: boolean;
  hasSearchRegionPriority: boolean;
  searchRegionPartCount?: number;
  searchLocationPartCount?: number;
  queryHasEncodedComma: boolean;
  queryHasLiteralComma: boolean;
  queryLength: number;
  searchTextLength?: number;
  searchLocationInChicago?: boolean;
  lang?: string;
  limitToCountries?: string;
  searchRegionPriority?: string;
  transportType?: string;
}

export interface AppleErrorDiagnostics {
  contentType?: string;
  appleMessage?: string;
  appleDetails?: string[];
  responseKeys?: string[];
}

export interface AppleSearchResultDiagnostics {
  outsideChicagoCount: number;
  countryCodes: string[];
  responseKeys: string[];
}

/** Removes queries, coordinates, and URLs from Apple error text before it is logged. */
export function scrubMapsLogText(text: string, secrets: readonly string[] = []): string {
  let scrubbed = text;
  for (const secret of [...secrets].filter(Boolean).sort((a, b) => b.length - a.length)) {
    scrubbed = scrubbed.split(secret).join('[redacted]');
  }
  return scrubbed
    .replace(URL_TEXT, '[redacted]')
    .replace(COORDINATE_TEXT, '[redacted]')
    .slice(0, MAX_LOG_TEXT);
}

export function requestDiagnostics(
  params: Record<string, string>,
  query: string,
): AppleRequestDiagnostics {
  const diagnostics: AppleRequestDiagnostics = {
    paramNames: Object.keys(params).sort(),
    hasSearchRegion: params.searchRegion !== undefined,
    hasSearchLocation: params.searchLocation !== undefined,
    hasSearchRegionPriority: params.searchRegionPriority !== undefined,
    queryHasEncodedComma: query.includes('%2C'),
    queryHasLiteralComma: query.includes(','),
    queryLength: query.length,
  };
  if (params.searchRegion !== undefined) {
    diagnostics.searchRegionPartCount = params.searchRegion.split(',').length;
  }
  if (params.searchLocation !== undefined) {
    diagnostics.searchLocationPartCount = params.searchLocation.split(',').length;
    diagnostics.searchLocationInChicago = locationInChicago(params.searchLocation);
  }
  if (params.q !== undefined) diagnostics.searchTextLength = params.q.length;
  for (const name of SAFE_PARAM_VALUES) {
    const value = params[name];
    if (value !== undefined) diagnostics[name] = value;
  }
  return diagnostics;
}

export function searchResultDiagnostics(
  body: unknown,
  results: ReadonlyArray<{
    coordinate: { latitude: number; longitude: number };
    countryCode?: string;
  }>,
): AppleSearchResultDiagnostics {
  return {
    outsideChicagoCount: results.filter(
      (result) =>
        !inChicagoArea({ lat: result.coordinate.latitude, lng: result.coordinate.longitude }),
    ).length,
    countryCodes: [
      ...new Set(results.flatMap((result) => (result.countryCode ? [result.countryCode] : []))),
    ].sort(),
    responseKeys: objectKeys(body),
  };
}

export async function readAppleError(
  response: Response,
  secrets: readonly string[],
): Promise<AppleErrorDiagnostics> {
  const diagnostics: AppleErrorDiagnostics = {};
  const contentType = response.headers.get('content-type');
  if (contentType) diagnostics.contentType = contentType;
  const body: unknown = await response.json().catch(() => undefined);
  if (body === undefined) return diagnostics;
  diagnostics.responseKeys = objectKeys(body);
  if (!isRecord(body)) return diagnostics;
  if (typeof body.message === 'string') {
    diagnostics.appleMessage = scrubMapsLogText(body.message, secrets);
  }
  if (Array.isArray(body.details)) {
    diagnostics.appleDetails = body.details
      .filter((detail): detail is string => typeof detail === 'string')
      .map((detail) => scrubMapsLogText(detail, secrets));
  }
  return diagnostics;
}

export function parseIssuePaths(issues: ReadonlyArray<{ path: PropertyKey[] }>): string[] {
  return issues.map((issue) => issue.path.map(String).join('.') || '(root)');
}

function locationInChicago(value: string): boolean | undefined {
  const [latText, lngText] = value.split(',');
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return inChicagoArea({ lat, lng });
}

function objectKeys(body: unknown): string[] {
  return isRecord(body) ? Object.keys(body).sort() : [];
}

function isRecord(body: unknown): body is Record<string, unknown> {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}
