import type { LatLng } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';

import { MapsProviderKind } from '../../config.js';
import { CHICAGO_BOUNDS as chicago, chicagoSuggestions } from '../placeSearch.js';
import {
  AppleSearchMode,
  MapsFailureReason,
  MapsOperation,
  MapsUpstreamError,
  type Directions,
  type MapsProvider,
  type Place,
  type TransportType,
} from '../types.js';
import { logMapsRequest, type MapsRequestCounts } from '../usageLog.js';
import { requestDiagnostics, searchResultDiagnostics } from './diagnostics.js';
import {
  DEFAULT_TIMEOUT_MS,
  appleGet,
  appleQuery,
  parseBodyWithRaw,
  statusErrorFromResponse,
} from './http.js';

export interface AccessTokenSource {
  getAccessToken(): Promise<string>;
  invalidate(): void;
}

export interface AppleMapsProviderOptions {
  tokens: AccessTokenSource;
  log: FastifyBaseLogger;
  timeoutMs?: number;
}

const searchRegion = [chicago.north, chicago.east, chicago.south, chicago.west].join(',');

const LocationSchema = z.object({ latitude: z.number(), longitude: z.number() });

const SearchResponseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        coordinate: LocationSchema,
        formattedAddressLines: z.array(z.string()).optional(),
        countryCode: z.string().optional(),
      }),
    )
    .default([]),
});

const DirectionsResponseSchema = z.object({
  routes: z
    .array(
      z.object({
        distanceMeters: z.number(),
        durationSeconds: z.number(),
        stepIndexes: z.array(z.int()).default([]),
      }),
    )
    .default([]),
  steps: z
    .array(
      z.object({
        stepPathIndex: z.int(),
        distanceMeters: z.number().default(0),
        instructions: z.string().optional(),
      }),
    )
    .default([]),
  stepPaths: z.array(z.array(LocationSchema)).default([]),
});

const coordinate = (point: LatLng): string => `${point.lat},${point.lng}`;

const SEARCH_MODES = [
  AppleSearchMode.RequiredRegion,
  AppleSearchMode.Region,
  AppleSearchMode.Location,
] as const;

function searchParams(q: string, near: LatLng, mode: AppleSearchMode): Record<string, string> {
  return {
    q,
    searchLocation: coordinate(near),
    ...(mode === AppleSearchMode.Location ? {} : { searchRegion }),
    ...(mode === AppleSearchMode.RequiredRegion ? { searchRegionPriority: 'required' } : {}),
    limitToCountries: 'US',
    lang: 'en-US',
  };
}

/** Apple Maps Server API client. Docs: https://developer.apple.com/documentation/applemapsserverapi */
export class AppleMapsProvider implements MapsProvider {
  readonly name = MapsProviderKind.Apple;
  private readonly timeoutMs: number;

  constructor(private readonly options: AppleMapsProviderOptions) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async search(q: string, near: LatLng): Promise<Place[]> {
    let lastError: unknown;
    for (const mode of SEARCH_MODES) {
      try {
        return await this.searchOnce(q, near, mode);
      } catch (error) {
        lastError = error;
        const retry =
          error instanceof MapsUpstreamError &&
          error.status === 400 &&
          mode !== AppleSearchMode.Location;
        if (!retry) throw error;
      }
    }
    throw lastError;
  }

  private searchOnce(q: string, near: LatLng, mode: AppleSearchMode): Promise<Place[]> {
    const params = searchParams(q, near, mode);
    const counts: MapsRequestCounts = {
      searchMode: mode,
      ...requestDiagnostics(params, appleQuery(params)),
    };
    return logMapsRequest(
      this.options.log,
      this.name,
      MapsOperation.Search,
      async () => {
        const response = await this.get(MapsOperation.Search, '/v1/search', params, counts);
        const { data, raw } = await parseBodyWithRaw(
          response,
          SearchResponseSchema,
          MapsOperation.Search,
        );
        const { results } = data;
        const places = chicagoSuggestions(
          results.map((result) => ({
            name: result.name,
            address: result.formattedAddressLines?.length
              ? result.formattedAddressLines.join(', ')
              : null,
            lat: result.coordinate.latitude,
            lng: result.coordinate.longitude,
          })),
        );
        counts.appleResultCount = results.length;
        counts.placeCount = places.length;
        Object.assign(counts, searchResultDiagnostics(raw, results));
        return places;
      },
      counts,
    );
  }

  directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions> {
    const params = {
      origin: coordinate(from),
      destination: coordinate(to),
      transportType: transport,
      lang: 'en-US',
    };
    const counts: MapsRequestCounts = requestDiagnostics(params, appleQuery(params));
    return logMapsRequest(
      this.options.log,
      this.name,
      MapsOperation.Directions,
      async () => {
        const response = await this.get(MapsOperation.Directions, '/v1/directions', params, counts);
        const { data, raw } = await parseBodyWithRaw(
          response,
          DirectionsResponseSchema,
          MapsOperation.Directions,
        );
        counts.responseKeys =
          raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.keys(raw).sort() : [];
        return toDirections(data);
      },
      counts,
    );
  }

  /** Retries once with a fresh token on 401, since Apple may revoke a cached token early. */
  private async get(
    operation: MapsOperation,
    path: string,
    params: Record<string, string>,
    counts: MapsRequestCounts,
  ): Promise<Response> {
    const { tokens } = this.options;
    const send = async () =>
      appleGet({
        path,
        params,
        bearer: await tokens.getAccessToken(),
        timeoutMs: this.timeoutMs,
        label: operation,
      });
    let response = await send();
    if (response.status === 401) {
      tokens.invalidate();
      counts.retriedAfter401 = true;
      response = await send();
    }
    if (!response.ok) {
      throw await statusErrorFromResponse(operation, response, Object.values(params));
    }
    return response;
  }
}

/**
 * The response flattens every route's steps into one array and every step's path into another;
 * consecutive step paths share an endpoint, so duplicates are dropped when joining them.
 */
function toDirections(body: z.output<typeof DirectionsResponseSchema>): Directions {
  const route = body.routes[0];
  if (!route) throw new MapsUpstreamError('No route found', MapsFailureReason.Malformed, 200);
  const polyline: Directions['polyline'] = [];
  const steps = route.stepIndexes.map((index) => {
    const step = body.steps[index];
    if (!step) {
      throw new MapsUpstreamError(
        'Apple Maps directions response was malformed',
        MapsFailureReason.Malformed,
        200,
      );
    }
    const path = body.stepPaths[step.stepPathIndex] ?? [];
    return {
      instruction: step.instructions ?? '',
      distanceMeters: step.distanceMeters,
      pathIndex: appendPath(polyline, path),
    };
  });
  return {
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    polyline,
    steps,
  };
}

/**
 * Appends a step's path to the polyline, skipping repeated points, and returns the index where
 * the step starts. A step with no points of its own starts where the line so far ends.
 */
function appendPath(
  polyline: Directions['polyline'],
  path: ReadonlyArray<z.output<typeof LocationSchema>>,
): number {
  const isNew = ({ latitude, longitude }: z.output<typeof LocationSchema>) => {
    const last = polyline.at(-1);
    return last?.[0] !== latitude || last[1] !== longitude;
  };
  const start = path[0] && isNew(path[0]) ? polyline.length : Math.max(0, polyline.length - 1);
  for (const point of path) {
    if (isNew(point)) polyline.push([point.latitude, point.longitude]);
  }
  return start;
}
