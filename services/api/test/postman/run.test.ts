import { EventEmitter } from 'node:events';

import type { NewmanRunOptions } from 'newman';
import { describe, expect, it, vi } from 'vitest';

import type { AppCheckMintConfig } from '../../scripts/smoke/config.js';
import {
  PostmanTarget,
  parseTarget,
  resolveRunConfig,
  runPostman,
  copyToken,
  type NewmanRun,
} from '../../postman/run.js';

const DEV_MINT_CONFIG: AppCheckMintConfig = {
  appId: '1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc',
  projectId: 'chidock-dev-ef32',
  serviceAccount: 'appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com',
};
const DEV_TOKEN = 'minted-dev-token-9c1e';
const SENSITIVE_URL =
  'https://api.example.test/v1/places/search?q=Union%20Station&near=41.8781,-87.6298';

const REQUEST_NAMES = [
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
];

interface FakeItem {
  name: string;
  code?: number;
  requestError?: Error & { code?: string };
  assertions?: { name: string; error?: Error }[];
}

const passing = (names = REQUEST_NAMES): FakeItem[] =>
  names.map((name) => ({ name, code: 200, assertions: [{ name: 'status is 200' }] }));

/** Replays Newman's event order: request, its assertions, then item; done last. */
function fakeNewman(items: FakeItem[]): { run: NewmanRun; options: NewmanRunOptions[] } {
  const options: NewmanRunOptions[] = [];
  const run: NewmanRun = (runOptions) => {
    options.push(runOptions);
    const emitter = new EventEmitter();
    setImmediate(() => {
      let assertionCount = 0;
      for (const item of items) {
        const args = { item: { name: item.name }, request: { url: SENSITIVE_URL } };
        emitter.emit('request', item.requestError ?? null, {
          ...args,
          response: item.requestError ? undefined : { code: item.code },
        });
        for (const assertion of item.assertions ?? []) {
          assertionCount += 1;
          emitter.emit('assertion', assertion.error ?? null, {
            ...args,
            assertion: assertion.name,
          });
        }
        emitter.emit('item', null, args);
      }
      emitter.emit('done', null, {
        run: {
          stats: {
            requests: { total: items.length, failed: 0, pending: 0 },
            assertions: { total: assertionCount, failed: 0, pending: 0 },
          },
          failures: [],
        },
      });
    });
    return emitter;
  };
  return { run, options };
}

async function run(target: PostmanTarget, items: FakeItem[], env = {}, mint = vi.fn()) {
  const lines: string[] = [];
  const newman = fakeNewman(items);
  const code = await runPostman(target, env, {
    mint,
    newmanRun: newman.run,
    write: (line) => lines.push(line),
  });
  return { code, lines, options: newman.options, mint };
}

describe('parseTarget', () => {
  it('defaults to local and accepts local or dev', () => {
    expect(parseTarget(undefined)).toBe(PostmanTarget.Local);
    expect(parseTarget('local')).toBe(PostmanTarget.Local);
    expect(parseTarget('dev')).toBe(PostmanTarget.Dev);
  });

  it('rejects any other target', () => {
    expect(() => parseTarget('prod')).toThrow('Unknown target');
  });
});

describe('resolveRunConfig', () => {
  it('uses the local environment without App Check', () => {
    const config = resolveRunConfig(PostmanTarget.Local, {});
    expect(config.collectionPath).toMatch(/postman[\\/]chidock-api\.postman_collection\.json$/);
    expect(config.environmentPath).toMatch(/postman[\\/]local\.postman_environment\.json$/);
    expect(config.envVar).toEqual([]);
    expect(config.appCheck).toBeNull();
  });

  it('overrides baseUrl from API_URL', () => {
    const config = resolveRunConfig(PostmanTarget.Local, { API_URL: 'http://127.0.0.1:9999' });
    expect(config.envVar).toEqual([{ key: 'baseUrl', value: 'http://127.0.0.1:9999' }]);
  });

  it('builds the dev mint config from the dev environment file', () => {
    const config = resolveRunConfig(PostmanTarget.Dev, {});
    expect(config.environmentPath).toMatch(/postman[\\/]dev\.postman_environment\.json$/);
    expect(config.appCheck).toEqual(DEV_MINT_CONFIG);
  });
});

describe('runPostman', () => {
  it('prints one PASS line per request and exits 0 when everything passed', async () => {
    const { code, lines, options } = await run(PostmanTarget.Local, passing());
    expect(code).toBe(0);
    expect(lines).toEqual([
      ...REQUEST_NAMES.map((name) => `PASS ${name} (200)`),
      'postman local: 11 requests, 11 assertions, 0 failed',
    ]);
    expect(options[0]).toMatchObject({ reporters: [], envVar: [] });
  });

  it('prints each failed assertion and exits 1', async () => {
    const items = passing();
    items[4] = {
      name: 'Unknown station',
      code: 500,
      assertions: [
        { name: 'status is 404', error: new Error(`expected 500 from ${SENSITIVE_URL}`) },
        { name: 'error code is STATION_NOT_FOUND', error: new Error('nope') },
      ],
    };
    const { code, lines } = await run(PostmanTarget.Local, items);
    expect(code).toBe(1);
    expect(lines).toContain('FAIL Unknown station: status is 404');
    expect(lines).toContain('FAIL Unknown station: error code is STATION_NOT_FOUND');
    expect(lines).not.toContain('PASS Unknown station (500)');
    expect(lines.at(-1)).toBe('postman local: 11 requests, 12 assertions, 2 failed');
  });

  it('reports a request that errored by its error code', async () => {
    const items = passing();
    const error = Object.assign(new Error(`connect ECONNREFUSED ${SENSITIVE_URL}`), {
      code: 'ECONNREFUSED',
    });
    items[6] = { name: 'Trip', requestError: error };
    const { code, lines } = await run(PostmanTarget.Local, items);
    expect(code).toBe(1);
    expect(lines).toContain('FAIL Trip: request failed (ECONNREFUSED)');
    expect(lines.at(-1)).toBe('postman local: 11 requests, 10 assertions, 1 failed');
  });

  it('exits 1 when fewer requests ran than the collection holds', async () => {
    const { code, lines } = await run(PostmanTarget.Local, passing(REQUEST_NAMES.slice(0, 10)));
    expect(code).toBe(1);
    expect(lines.at(-1)).toBe('postman local: 10 requests, 10 assertions, 0 failed');
  });

  it('never prints URLs, coordinates, or query text', async () => {
    const items = passing();
    items[8] = {
      name: 'Place search',
      code: 500,
      assertions: [{ name: 'status is 200', error: new Error(SENSITIVE_URL) }],
    };
    items[9] = {
      name: 'Place search too short',
      requestError: new Error(`socket hang up ${SENSITIVE_URL}`),
    };
    const { lines } = await run(PostmanTarget.Local, items);
    const output = lines.join('\n');
    for (const secret of ['http', '41.8781', '-87.6298', 'Union', 'near=']) {
      expect(output).not.toContain(secret);
    }
    expect(lines).toContain('FAIL Place search too short: request failed (unknown)');
  });

  it('mints a dev token and passes it to Newman only', async () => {
    const mint = vi.fn().mockResolvedValue(DEV_TOKEN);
    const { code, lines, options } = await run(PostmanTarget.Dev, passing(), {}, mint);
    expect(code).toBe(0);
    expect(mint).toHaveBeenCalledWith(DEV_MINT_CONFIG);
    expect(options[0]?.envVar).toEqual([{ key: 'appCheckToken', value: DEV_TOKEN }]);
    expect(lines.join('\n')).not.toContain(DEV_TOKEN);
    expect(lines.at(-1)).toBe('postman dev: 11 requests, 11 assertions, 0 failed');
  });

  it('does not mint for local', async () => {
    const { mint } = await run(PostmanTarget.Local, passing());
    expect(mint).not.toHaveBeenCalled();
  });

  it('stops before Newman when minting fails', async () => {
    const mint = vi
      .fn()
      .mockRejectedValue(new Error(`denied for ${DEV_MINT_CONFIG.serviceAccount}`));
    const { code, lines, options } = await run(PostmanTarget.Dev, passing(), {}, mint);
    expect(code).toBe(1);
    expect(lines).toEqual(['FAIL app-check-token']);
    expect(options).toEqual([]);
  });
});

describe('copyToken', () => {
  function capture() {
    const out = { stdout: '', stderr: '' };
    return {
      out,
      stdout: (text: string) => (out.stdout += text),
      stderr: (text: string) => (out.stderr += text),
    };
  }

  it('copies the token to the clipboard and prints only a confirmation', async () => {
    const { out, stdout, stderr } = capture();
    const mint = vi.fn().mockResolvedValue(DEV_TOKEN);
    const copy = vi.fn();
    expect(await copyToken({}, { mint, copy, stdout, stderr })).toBe(0);
    expect(mint).toHaveBeenCalledWith(DEV_MINT_CONFIG);
    expect(copy).toHaveBeenCalledWith(DEV_TOKEN);
    expect(out).toEqual({ stdout: 'App Check token copied to clipboard\n', stderr: '' });
  });

  it('reports a clipboard failure without printing the token', async () => {
    const { out, stdout, stderr } = capture();
    const mint = vi.fn().mockResolvedValue(DEV_TOKEN);
    const copy = vi.fn(() => {
      throw new Error(`spawn pbcopy ENOENT for ${DEV_TOKEN}`);
    });
    expect(await copyToken({}, { mint, copy, stdout, stderr })).toBe(1);
    expect(out).toEqual({ stdout: '', stderr: 'FAIL clipboard: could not run pbcopy\n' });
  });

  it('reports a mint failure without the error message', async () => {
    const { out, stdout, stderr } = capture();
    const mint = vi.fn().mockRejectedValue(new Error('permission denied on signer'));
    const copy = vi.fn();
    expect(await copyToken({}, { mint, copy, stdout, stderr })).toBe(1);
    expect(copy).not.toHaveBeenCalled();
    expect(out).toEqual({ stdout: '', stderr: 'FAIL app-check-token\n' });
  });
});
