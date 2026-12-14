import type { Server } from 'node:http';

import { FIXTURE_NOW } from '@chidock/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { createRefreshServer } from '../src/server.js';
import {
  INFO_URL,
  STATUS_URL,
  fakeFetch,
  recordingWriter,
  type RecordingWriter,
} from './helpers.js';

const ENV = {
  DATABASE_URL: 'postgres://chidock_refresh:dev@localhost:5432/chidock',
  GBFS_STATION_INFORMATION_URL: INFO_URL,
  GBFS_STATION_STATUS_URL: STATUS_URL,
};

interface Harness {
  port: number;
  raw: string;
  lines: Record<string, unknown>[];
  fetchImpl: ReturnType<typeof fakeFetch>;
  writers: RecordingWriter[];
  created: number;
  close: () => Promise<void>;
}

async function startHarness(
  options: {
    env?: NodeJS.ProcessEnv;
    writer?: RecordingWriter;
    createWriter?: () => RecordingWriter;
  } = {},
): Promise<Harness> {
  let raw = '';
  const writers: RecordingWriter[] = [];
  let created = 0;
  const fetchImpl = fakeFetch();
  const server = createRefreshServer({
    env: options.env ?? ENV,
    stdout: { write: (chunk: string) => (raw += chunk) },
    fetchImpl: fetchImpl.fetchImpl,
    now: () => FIXTURE_NOW,
    createWriter:
      options.createWriter ??
      (() => {
        created += 1;
        const writer = options.writer ?? recordingWriter();
        writers.push(writer);
        return writer;
      }),
  });
  const port = await listen(server);
  return {
    port,
    get raw() {
      return raw;
    },
    get lines() {
      return raw
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Record<string, unknown>);
    },
    fetchImpl,
    writers,
    get created() {
      return created;
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('expected the server to listen on a port'));
        return;
      }
      resolve(address.port);
    });
  });
}

async function request(port: number, path: string, method = 'POST'): Promise<Response> {
  return fetch(`http://127.0.0.1:${port}${path}`, { method });
}

describe('createRefreshServer', () => {
  let harness: Harness | undefined;

  afterEach(async () => {
    await harness?.close();
    harness = undefined;
  });

  it('answers 204 with an empty body, writes one snapshot, and logs snapshot_written', async () => {
    harness = await startHarness();
    const response = await request(harness.port, '/refresh');
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(harness.writers).toHaveLength(1);
    expect(harness.writers[0]!.written).toHaveLength(1);
    expect(harness.writers[0]!.closed).toBe(1);
    expect(harness.lines).toHaveLength(1);
    expect(harness.lines[0]).toMatchObject({
      severity: 'INFO',
      event: 'snapshot_written',
    });
  });

  it('answers 500 and logs WRITE_FAILED when the writer throws', async () => {
    const writer = recordingWriter({ failWith: new Error('DEADLINE_EXCEEDED') });
    harness = await startHarness({ writer });
    const response = await request(harness.port, '/refresh');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('');
    expect(harness.lines).toEqual([
      {
        severity: 'ERROR',
        message: 'snapshot write failed',
        event: 'refresh_failed',
        reason: 'WRITE_FAILED',
      },
    ]);
  });

  it('answers 500 and logs INVALID_CONFIG when the environment has no database settings', async () => {
    harness = await startHarness({ env: {} });
    const response = await request(harness.port, '/refresh');
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('');
    expect(harness.created).toBe(0);
    expect(harness.lines).toHaveLength(1);
    expect(harness.lines[0]).toMatchObject({
      event: 'refresh_failed',
      reason: 'INVALID_CONFIG',
    });
  });

  it('answers 405 for GET /refresh and does not fetch or create a writer', async () => {
    harness = await startHarness();
    const response = await request(harness.port, '/refresh', 'GET');
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
    expect(harness.fetchImpl.calls).toHaveLength(0);
    expect(harness.created).toBe(0);
    expect(harness.raw).toBe('');
  });

  it('answers 404 for any other path and does not fetch or create a writer', async () => {
    harness = await startHarness();
    const response = await request(harness.port, '/other');
    expect(response.status).toBe(404);
    expect(harness.fetchImpl.calls).toHaveLength(0);
    expect(harness.created).toBe(0);
    expect(harness.raw).toBe('');
  });

  it('creates and closes a writer for each sequential refresh', async () => {
    harness = await startHarness();
    expect((await request(harness.port, '/refresh')).status).toBe(204);
    expect((await request(harness.port, '/refresh')).status).toBe(204);
    expect(harness.writers).toHaveLength(2);
    expect(harness.writers.map((writer) => writer.closed)).toEqual([1, 1]);
  });

  it('ignores the query string and never logs it', async () => {
    harness = await startHarness();
    const response = await request(harness.port, '/refresh?lat=41.88&q=home');
    expect(response.status).toBe(204);
    expect(harness.raw).not.toContain('41.88');
    expect(harness.raw).not.toContain('home');
    expect(harness.raw).not.toContain('/refresh');
  });
});
