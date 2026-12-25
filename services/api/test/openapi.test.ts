import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { renderOpenApi } from '../src/openapi.js';

type Doc = {
  openapi: string;
  info: { title: string };
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, unknown>; schemas: Record<string, unknown> };
};
type Operation = {
  security?: unknown;
  parameters?: { name: string; in: string; required?: boolean; schema: Record<string, unknown> }[];
  responses: Record<string, { content?: Record<string, { schema: unknown }> }>;
};

const committedPath = fileURLToPath(new URL('../../../docs/api/openapi.json', import.meta.url));

async function render(): Promise<Doc> {
  return JSON.parse(await renderOpenApi()) as Doc;
}

describe('OpenAPI document', () => {
  it('describes the API with the AppCheck security scheme', async () => {
    const doc = await render();
    expect(doc.openapi).toMatch(/^3\.1\./);
    expect(doc.info.title).toBe('ChiDock API');
    expect(doc.components.securitySchemes.AppCheck).toEqual({
      type: 'apiKey',
      in: 'header',
      name: 'X-Firebase-AppCheck',
    });
    expect(Object.keys(doc.components.schemas)).toEqual(
      expect.arrayContaining(['Station', 'SnapshotMeta', 'ErrorResponse']),
    );
  });

  it('documents every route with response schemas', async () => {
    const { paths } = await render();
    expect(Object.keys(paths).sort()).toEqual([
      '/health',
      '/v1/directions',
      '/v1/places',
      '/v1/places/search',
      '/v1/stations/nearby',
      '/v1/stations/{id}',
      '/v1/trip',
    ]);

    const health = paths['/health']?.get;
    expect(health?.security).toBeUndefined();
    expect(health?.responses['200']?.content?.['application/json']?.schema).toBeDefined();

    for (const [route, statuses] of [
      ['/v1/stations/nearby', ['200', '400', '401', '429', '503']],
      ['/v1/stations/{id}', ['200', '400', '401', '404', '429', '503']],
      ['/v1/trip', ['200', '400', '401', '429', '502', '503']],
      ['/v1/places', ['200', '400', '401', '429', '502']],
      ['/v1/places/search', ['200', '400', '401', '429', '502']],
      ['/v1/directions', ['200', '400', '401', '429', '502']],
    ] as const) {
      const op = paths[route]?.get;
      expect(op?.security).toEqual([{ AppCheck: [] }]);
      expect(Object.keys(op?.responses ?? {}).sort()).toEqual([...statuses].sort());
      for (const status of statuses) {
        expect(op?.responses[status]?.content?.['application/json']?.schema).toBeDefined();
      }
    }
  });

  it('lists the query parameters with their constraints', async () => {
    const { paths } = await render();
    const params = paths['/v1/stations/nearby']?.get?.parameters ?? [];
    const byName = Object.fromEntries(params.map((p) => [p.name, p]));
    expect(Object.keys(byName).sort()).toEqual(['lat', 'limit', 'lng', 'min', 'mode']);
    expect(byName.lat).toMatchObject({ in: 'query', required: true });
    expect(byName.lat?.schema).toMatchObject({ type: 'number', minimum: -90, maximum: 90 });
    expect(byName.mode?.schema).toMatchObject({ enum: ['pickup', 'dropoff'] });
    expect(byName.min?.schema).toMatchObject({
      type: 'integer',
      minimum: 0,
      maximum: 20,
      default: 2,
    });
    expect(byName.limit?.schema).toMatchObject({
      type: 'integer',
      minimum: 1,
      maximum: 20,
      default: 5,
    });
  });

  it('lists the trip and place search parameters', async () => {
    const { paths } = await render();
    const trip = Object.fromEntries(
      (paths['/v1/trip']?.get?.parameters ?? []).map((p) => [p.name, p]),
    );
    expect(Object.keys(trip).sort()).toEqual(['from', 'minBikes', 'minDocks', 'to']);
    expect(trip.from).toMatchObject({ in: 'query', required: true });
    expect(trip.from?.schema).toMatchObject({ type: 'string', pattern: expect.any(String) });
    expect(trip.minBikes?.schema).toMatchObject({
      type: 'integer',
      minimum: 1,
      maximum: 20,
      default: 2,
    });

    const search = Object.fromEntries(
      (paths['/v1/places/search']?.get?.parameters ?? []).map((p) => [p.name, p]),
    );
    expect(search.q).toMatchObject({ in: 'query', required: true });
    expect(search.q?.schema).toMatchObject({ type: 'string', minLength: 2, maxLength: 100 });
    expect(search.near?.required).not.toBe(true);
    expect(search.near?.schema).toMatchObject({ default: '41.8781,-87.6298' });
  });

  it('lists the directions parameters and step positions', async () => {
    const doc = await render();
    const directions = Object.fromEntries(
      (doc.paths['/v1/directions']?.get?.parameters ?? []).map((p) => [p.name, p]),
    );
    expect(Object.keys(directions).sort()).toEqual(['from', 'mode', 'to']);
    for (const name of ['from', 'to', 'mode']) {
      expect(directions[name]).toMatchObject({ in: 'query', required: true });
    }
    expect(directions.mode?.schema).toMatchObject({ enum: ['walk', 'ride'] });

    const leg = doc.components.schemas.TripLeg as {
      properties: { steps: { items: { properties: Record<string, unknown>; required: string[] } } };
    };
    expect(leg.properties.steps.items.properties.pathIndex).toMatchObject({
      type: 'integer',
      minimum: 0,
    });
    expect(leg.properties.steps.items.required).toContain('pathIndex');
  });

  it('names the trip and place schemas', async () => {
    const doc = await render();
    expect(Object.keys(doc.components.schemas)).toEqual(
      expect.arrayContaining(['Trip', 'TripLeg', 'Place', 'LatLng']),
    );
  });

  it('is deterministic and matches the committed docs/api/openapi.json', async () => {
    const first = await renderOpenApi();
    expect(await renderOpenApi()).toBe(first);
    expect(await readFile(committedPath, 'utf8')).toBe(first);
  });
});
