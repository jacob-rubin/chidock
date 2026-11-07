import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const POSTMAN_DIR = new URL('../../postman/', import.meta.url);

interface PostmanEvent {
  listen: string;
  script: { exec: string[] };
}

interface PostmanItem {
  name: string;
  event?: PostmanEvent[];
  request: { method: string; header?: { key: string; value: string }[]; url: { raw: string } };
}

interface PostmanCollection {
  info: { name: string; schema: string };
  event?: PostmanEvent[];
  variable?: { key: string; value: string }[];
  item: PostmanItem[];
}

interface PostmanEnvironment {
  name: string;
  values: { key: string; value: string; type: string; enabled: boolean }[];
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(new URL(file, POSTMAN_DIR), 'utf8')) as T;
}

const collection = readJson<PostmanCollection>('chidock-api.postman_collection.json');
const local = readJson<PostmanEnvironment>('local.postman_environment.json');
const dev = readJson<PostmanEnvironment>('dev.postman_environment.json');

const script = (events: PostmanEvent[] | undefined, listen: string) =>
  (events ?? [])
    .filter((event) => event.listen === listen)
    .flatMap((event) => event.script.exec)
    .join('\n');

const values = (environment: PostmanEnvironment) =>
  Object.fromEntries(environment.values.map((entry) => [entry.key, entry.value]));

describe('Postman collection', () => {
  it('is a v2.1 collection named ChiDock API', () => {
    expect(collection.info).toEqual({
      name: 'ChiDock API',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    });
  });

  it('lists the eleven requests in order', () => {
    expect(collection.item.map((item) => item.name)).toEqual([
      'Health',
      'Nearby pickup',
      'Nearby dropoff',
      'Station by id',
      'Unknown station',
      'Nearby missing mode',
      'Trip',
      'Trip bad from',
      'Place search',
      'Place search too short',
      'No App Check token',
    ]);
  });

  it('sends every request as a GET to baseUrl with at least one test', () => {
    for (const item of collection.item) {
      expect(item.request.method, item.name).toBe('GET');
      expect(item.request.url.raw, item.name).toMatch(/^\{\{baseUrl\}\}\//);
      expect(script(item.event, 'test'), item.name).toContain('pm.test(');
    }
  });

  it('defines the fixed center and destination landmarks', () => {
    expect(collection.variable).toEqual([
      { key: 'centerLat', value: '41.8781' },
      { key: 'centerLng', value: '-87.6298' },
      { key: 'destLat', value: '41.8916' },
      { key: 'destLng', value: '-87.6094' },
    ]);
  });

  it('adds the App Check header from appCheckToken and removes it for the negative case', () => {
    const prerequest = script(collection.event, 'prerequest');
    expect(prerequest).toContain("pm.environment.get('appCheckToken')");
    expect(prerequest).toContain("key: 'X-Firebase-AppCheck', value: token");
    const negative = collection.item.find((item) => item.name === 'No App Check token');
    expect(script(negative?.event, 'prerequest')).toContain(
      "pm.request.headers.remove('X-Firebase-AppCheck')",
    );
  });

  it('never stores an App Check header value', () => {
    for (const item of collection.item) {
      const headers = (item.request.header ?? []).map((header) => header.key.toLowerCase());
      expect(headers, item.name).not.toContain('x-firebase-appcheck');
    }
  });
});

describe('Postman environments', () => {
  it('points local at the local API with App Check off', () => {
    expect(local.name).toBe('ChiDock local');
    expect(values(local)).toEqual({
      baseUrl: 'http://localhost:8080',
      appCheckEnforced: 'false',
      appCheckToken: '',
    });
  });

  it('points dev at the deployed API with its App Check signer', () => {
    expect(dev.name).toBe('ChiDock dev');
    expect(values(dev)).toEqual({
      baseUrl: 'https://chidock-api-3ywymqha3a-uc.a.run.app',
      appCheckEnforced: 'true',
      projectId: 'chidock-dev-ef32',
      firebaseAppId: '1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc',
      signerServiceAccount: 'appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com',
      appCheckToken: '',
    });
  });

  it('keeps appCheckToken empty and secret in both environments', () => {
    for (const environment of [local, dev]) {
      const token = environment.values.find((entry) => entry.key === 'appCheckToken');
      expect(token, environment.name).toMatchObject({ value: '', type: 'secret' });
    }
  });
});
