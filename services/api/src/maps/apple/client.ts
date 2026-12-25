import type { LatLng } from '@chidock/shared';
import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';

import { MapsProviderKind } from '../../config.js';
import { CHICAGO_BOUNDS as chicago, MAX_PLACES, inChicagoArea } from '../placeSearch.js';
import {
  MapsOperation,
  MapsUpstreamError,
  type Directions,
  type MapsProvider,
  type Place,
  type TransportType,
} from '../types.js';
import { logMapsRequest } from '../usageLog.js';
import { DEFAULT_TIMEOUT_MS, appleGet, parseBody, statusError } from './http.js';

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

const AutocompleteResponseSchema = z.object({
  results: z
    .array(
      z.object({
        completionUrl: z.string(),
      }),
    )
    .default([]),
});

const ApplePlaceSchema = z.object({
  id: z.string().min(1).optional(),
  alternateIds: z.array(z.string()).default([]),
  name: z.string(),
  coordinate: LocationSchema,
  formattedAddressLines: z.array(z.string()).optional(),
});

type ApplePlace = z.output<typeof ApplePlaceSchema>;

/** Search and Place ID lookup both answer with a list of places. */
const PlacesResponseSchema = z.object({ results: z.array(ApplePlaceSchema).default([]) });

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

/** An autocomplete result, which costs one more request to turn into a place with an ID. */
interface Completion {
  completionUrl: string;
}

const isPlace = (candidate: Place | Completion): candidate is Place => 'lat' in candidate;

/** The best unique Chicago candidates in rank order, counting each completion as a likely match. */
function topCandidates<T extends Place | Completion>(candidates: readonly T[]): T[] {
  const seen = new Set<string>();
  const top: T[] = [];
  for (const candidate of candidates) {
    if (top.length === MAX_PLACES) break;
    if (isPlace(candidate)) {
      const key = `${candidate.name.trim().toLowerCase()}|${candidate.lat.toFixed(5)},${candidate.lng.toFixed(5)}`;
      if (!inChicagoArea(candidate) || seen.has(key)) continue;
      seen.add(key);
    }
    top.push(candidate);
  }
  return top;
}

function toPlace(result: ApplePlace): Place {
  return {
    id: result.id ?? null,
    name: result.name,
    address: result.formattedAddressLines?.length ? result.formattedAddressLines.join(', ') : null,
    lat: result.coordinate.latitude,
    lng: result.coordinate.longitude,
  };
}

/** Apple Maps Server API client. Docs: https://developer.apple.com/documentation/applemapsserverapi */
export class AppleMapsProvider implements MapsProvider {
  readonly name = MapsProviderKind.Apple;
  private readonly timeoutMs: number;

  constructor(private readonly options: AppleMapsProviderOptions) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  search(q: string, near: LatLng): Promise<Place[]> {
    return logMapsRequest(this.options.log, this.name, MapsOperation.Search, async () => {
      const places = await this.locate(await this.autocomplete(q, near));
      return places.length > 0 ? places : this.textSearch(q);
    });
  }

  private async autocomplete(q: string, near: LatLng): Promise<Completion[]> {
    const response = await this.get(MapsOperation.Search, '/v1/searchAutocomplete', {
      q,
      searchRegion,
      searchRegionPriority: 'required',
      userLocation: coordinate(near),
      resultTypeFilter: 'Address,Poi',
      limitToCountries: 'US',
      lang: 'en-US',
    });
    const { results } = await parseBody(response, AutocompleteResponseSchema, MapsOperation.Search);
    return results;
  }

  private async textSearch(q: string): Promise<Place[]> {
    const response = await this.get(MapsOperation.Search, '/v1/search', {
      q,
      searchRegion,
      searchRegionPriority: 'required',
      limitToCountries: 'US',
      lang: 'en-US',
    });
    const { results } = await parseBody(response, PlacesResponseSchema, MapsOperation.Search);
    return topCandidates(results.map(toPlace));
  }

  private async locate(ranked: readonly Completion[]): Promise<Place[]> {
    const firstPass = await this.lookUpTop(ranked);
    // Each pass can take 5 s and the app gives up after 10, so gaps and failures get one more.
    const secondPass = await this.lookUpTop(firstPass);
    return topCandidates(secondPass.filter(isPlace));
  }

  /**
   * Looks up only the completions the list still needs and drops the ones Apple can't place.
   * A failed lookup stays a completion, so one bad answer can't fail the whole search.
   */
  private async lookUpTop(
    ranked: ReadonlyArray<Place | Completion>,
  ): Promise<Array<Place | Completion>> {
    const top = new Set(topCandidates(ranked));
    const located = await Promise.all(
      ranked.map((entry) =>
        !isPlace(entry) && top.has(entry)
          ? this.resolveCompletion(entry.completionUrl).catch(() => entry)
          : entry,
      ),
    );
    return located.filter((entry) => entry !== null);
  }

  private async resolveCompletion(completionUrl: string): Promise<Place | null> {
    const response = await this.get(MapsOperation.Search, completionUrl, { lang: 'en-US' });
    const { results } = await parseBody(response, PlacesResponseSchema, MapsOperation.Search);
    const first = results[0];
    return first ? toPlace(first) : null;
  }

  lookup(ids: readonly string[]): Promise<Place[]> {
    return logMapsRequest(this.options.log, this.name, MapsOperation.Lookup, async () => {
      const response = await this.get(MapsOperation.Lookup, '/v1/place', {
        ids: ids.join(','),
        lang: 'en-US',
      });
      const { results } = await parseBody(response, PlacesResponseSchema, MapsOperation.Lookup);
      return ids.flatMap((id) => {
        const match = results.find((place) => place.id === id || place.alternateIds.includes(id));
        // The app matches answers by the ID it saved, even when Apple prefers a newer one.
        return match ? { ...toPlace(match), id } : [];
      });
    });
  }

  directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions> {
    return logMapsRequest(this.options.log, this.name, MapsOperation.Directions, async () => {
      const response = await this.get(MapsOperation.Directions, '/v1/directions', {
        origin: coordinate(from),
        destination: coordinate(to),
        transportType: transport,
        lang: 'en-US',
      });
      const body = await parseBody(response, DirectionsResponseSchema, MapsOperation.Directions);
      return toDirections(body);
    });
  }

  /** Retries once with a fresh token on 401, since Apple may revoke a cached token early. */
  private async get(
    operation: MapsOperation,
    path: string,
    params?: Record<string, string>,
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
      response = await send();
    }
    if (!response.ok) throw statusError(operation, response.status);
    return response;
  }
}

/**
 * The response flattens every route's steps into one array and every step's path into another;
 * consecutive step paths share an endpoint, so duplicates are dropped when joining them.
 */
function toDirections(body: z.output<typeof DirectionsResponseSchema>): Directions {
  const route = body.routes[0];
  if (!route) throw new MapsUpstreamError('No route found');
  const polyline: Directions['polyline'] = [];
  const steps = route.stepIndexes.map((index) => {
    const step = body.steps[index];
    if (!step) throw new MapsUpstreamError('Apple Maps directions response was malformed');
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
