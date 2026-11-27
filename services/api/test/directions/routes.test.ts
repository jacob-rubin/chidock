import { LOOP, offsetMeters } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { MapsUpstreamError } from '../../src/maps/types.js';
import { AUTH, buildTestApp, type TestApp, type TestAppOptions } from '../helpers.js';
import { spyMaps } from '../trip/fixtures.js';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.app.close();
  t = undefined;
});

async function build(options: TestAppOptions = {}): Promise<TestApp> {
  t = await buildTestApp(options);
  return t;
}

const pair = ({ lat, lng }: { lat: number; lng: number }) => `${lat},${lng}`;
const TO = offsetMeters(LOOP, 2000, 0);

function get(url: string, headers: Record<string, string> = AUTH) {
  if (!t) throw new Error('build() first');
  return t.app.inject({ method: 'GET', url, headers });
}

const directionsUrl = (mode = 'ride', from = LOOP, to = TO) =>
  `/v1/directions?from=${pair(from)}&to=${pair(to)}&mode=${mode}`;

describe('GET /v1/directions', () => {
  it('returns one ride leg with cycling directions', async () => {
    await build();
    const res = await get(directionsUrl('ride'));
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      leg: {
        kind: 'ride',
        from: LOOP,
        to: TO,
        distanceMeters: 2600,
        durationSeconds: Math.round(2600 / 4.5),
        polyline: [
          [LOOP.lat, LOOP.lng],
          [TO.lat, TO.lng],
        ],
        steps: [{ instruction: 'Ride to destination', distanceMeters: 2600, pathIndex: 0 }],
      },
    });
  });

  it('returns one walk leg with walking directions', async () => {
    const { maps, directions } = spyMaps();
    await build({ maps });
    const res = await get(directionsUrl('walk'));
    expect(res.statusCode).toBe(200);
    expect(res.json().leg).toMatchObject({
      kind: 'walk',
      durationSeconds: Math.round(2600 / 1.4),
      steps: [{ instruction: 'Walk to destination', distanceMeters: 2600, pathIndex: 0 }],
    });
    expect(directions).toHaveBeenCalledExactlyOnceWith(LOOP, TO, 'Walking');
  });

  it('accepts points just under 25 km apart', async () => {
    await build();
    const res = await get(directionsUrl('ride', LOOP, offsetMeters(LOOP, 24_000, 0)));
    expect(res.statusCode).toBe(200);
  });

  it.each([
    ['missing mode', `/v1/directions?from=${pair(LOOP)}&to=${pair(TO)}`],
    ['mode=drive', directionsUrl('drive')],
    ['malformed from', `/v1/directions?from=abc&to=${pair(TO)}&mode=walk`],
    ['from out of range', `/v1/directions?from=91,0&to=${pair(TO)}&mode=walk`],
    ['missing to', `/v1/directions?from=${pair(LOOP)}&mode=walk`],
  ])('gives 400 VALIDATION_ERROR for %s without echoing values', async (_name, url) => {
    await build();
    const res = await get(url);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.message).not.toMatch(/\d{2}/);
  });

  it('gives 400 VALIDATION_ERROR without calling maps for points 30 km apart', async () => {
    const { maps, directions } = spyMaps();
    await build({ maps });
    const res = await get(directionsUrl('walk', LOOP, offsetMeters(LOOP, 30_000, 0)));
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Points are too far apart' },
    });
    expect(directions).not.toHaveBeenCalled();
  });

  it('gives 502 MAPS_UPSTREAM_ERROR and logs no coordinates when routing fails', async () => {
    const { maps, directions } = spyMaps();
    directions.mockRejectedValue(new MapsUpstreamError('Apple Maps directions request failed'));
    const { logs } = await build({ maps });
    const res = await get(directionsUrl());
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('MAPS_UPSTREAM_ERROR');
    expect(logs.requestEntries()).toEqual([
      expect.objectContaining({ route: '/v1/directions', statusCode: 502 }),
    ]);
    expect(logs.text).not.toMatch(/41\.8|87\.6|from=|to=/);
  });

  it('requires an App Check token', async () => {
    await build();
    const res = await get(directionsUrl(), {});
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('APP_CHECK_REQUIRED');
  });
});
