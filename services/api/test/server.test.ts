import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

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

  it('rejects a password database URL on Cloud Run', async () => {
    const server = startServer({
      K_SERVICE: 'chidock-api-xyz',
      APP_CHECK_ENFORCED: 'true',
      GCP_PROJECT_ID: 'project-xyz',
      DATABASE_URL: 'postgres://localhost/chidock',
    });
    expect(await server.exited).toBe(1);
    expect(server.lines).toHaveLength(1);
    const entry = JSON.parse(server.lines[0] ?? '') as Record<string, unknown>;
    expect(entry).toMatchObject({ severity: 'ERROR', event: 'config_invalid' });
    expect(entry.message).toContain('DATABASE_URL is not allowed');
    expect(server.lines[0]).not.toMatch(/chidock-api-xyz|project-xyz|localhost/);
  }, 20_000);
});
