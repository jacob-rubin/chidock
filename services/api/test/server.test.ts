import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { serializeSnapshot } from '@chidock/shared';
import { makeSnapshot } from '@chidock/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { testStations } from './helpers.js';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface Running {
  lines: string[];
  exited: Promise<number | null>;
  kill(signal: NodeJS.Signals): void;
  waitFor(predicate: (entry: Record<string, unknown>) => boolean): Promise<Record<string, unknown>>;
}

function startServer(env: Record<string, string>): Running {
  const child = spawn(
    process.execPath,
    ['--conditions=@chidock/source', '--import', 'tsx', 'src/server.ts'],
    { cwd: apiRoot, env: { PATH: process.env.PATH ?? '', ...env } },
  );
  const lines: string[] = [];
  const waiters: (() => void)[] = [];
  const onData = (chunk: Buffer) => {
    lines.push(...chunk.toString('utf8').split('\n').filter(Boolean));
    waiters.forEach((wake) => wake());
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  const exited = new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));

  const parsed = () =>
    lines.flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });

  return {
    lines,
    exited,
    kill: (signal) => child.kill(signal),
    waitFor: (predicate) =>
      new Promise((resolve, reject) => {
        const check = () => {
          const found = parsed().find(predicate);
          if (found) resolve(found);
        };
        waiters.push(check);
        void exited.then(() => reject(new Error(`server exited: ${lines.join('\n')}`)));
        check();
      }),
  };
}

describe('server entry point', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'chidock-server-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('exits 1 with one ERROR line when App Check is off on Cloud Run', async () => {
    const server = startServer({
      K_SERVICE: 'chidock-api-xyz',
      APP_CHECK_ENFORCED: 'false',
      GCP_PROJECT_ID: 'project-xyz',
    });
    expect(await server.exited).toBe(1);
    expect(server.lines).toHaveLength(1);
    const entry = JSON.parse(server.lines[0] ?? '') as Record<string, unknown>;
    expect(entry).toMatchObject({ severity: 'ERROR', event: 'config_invalid' });
    expect(entry.message).toContain('App Check must be enforced on Cloud Run');
    expect(server.lines[0]).not.toMatch(/chidock-api-xyz|project-xyz/);
  });

  it('serves a file snapshot and shuts down cleanly on SIGTERM', async () => {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const stations = testStations().map((s) => ({ ...s, lastReported: nowSeconds }));
    const file = path.join(dir, 'snapshot.json');
    await writeFile(file, serializeSnapshot(makeSnapshot(stations, new Date())));

    const server = startServer({
      APP_CHECK_ENFORCED: 'false',
      SNAPSHOT_STORE: 'file',
      SNAPSHOT_FILE: file,
      PORT: '0',
      APP_VERSION: 'server-test',
    });
    try {
      const started = await server.waitFor((e) => e.event === 'server_started');
      const base = `http://127.0.0.1:${String(started.port)}`;

      const health = await fetch(`${base}/healthz`);
      expect(await health.json()).toEqual({ ok: true, version: 'server-test' });

      const nearby = await fetch(
        `${base}/v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup&limit=2`,
      );
      expect(nearby.status).toBe(200);
      const body = (await nearby.json()) as { stations: unknown[] };
      expect(body.stations).toHaveLength(2);
    } finally {
      server.kill('SIGTERM');
    }
    expect(await server.exited).toBe(0);
    expect(server.lines.join('\n')).not.toContain('41.87');
  }, 20_000);
});
