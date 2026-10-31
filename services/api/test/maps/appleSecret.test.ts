import { describe, expect, it, vi } from 'vitest';

import { createSecretTextLoader, type SecretAccessClient } from '../../src/maps/apple/secret.js';

const NAME = 'projects/demo/secrets/apple-maps-private-key/versions/latest';

function fakeClient(data: Uint8Array | string = Buffer.from('-----BEGIN PRIVATE KEY-----')) {
  const accessSecretVersion = vi.fn((_request: { name: string }) =>
    Promise.resolve([{ payload: { data } }] as [{ payload: { data: Uint8Array | string } }]),
  );
  const client: SecretAccessClient = { accessSecretVersion };
  return { client, accessSecretVersion };
}

describe('createSecretTextLoader', () => {
  it('reads the secret version as UTF-8 once and caches it', async () => {
    const { client, accessSecretVersion } = fakeClient();
    const createClient = vi.fn(() => client);
    const load = createSecretTextLoader(NAME, createClient);
    expect(createClient).not.toHaveBeenCalled();
    const results = await Promise.all([load(), load()]);
    expect(await load()).toBe('-----BEGIN PRIVATE KEY-----');
    expect(results).toEqual(['-----BEGIN PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----']);
    expect(accessSecretVersion).toHaveBeenCalledTimes(1);
    expect(accessSecretVersion).toHaveBeenCalledWith({ name: NAME });
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it('retries after a failure instead of caching it', async () => {
    const { client, accessSecretVersion } = fakeClient();
    accessSecretVersion.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
    const load = createSecretTextLoader(NAME, () => client);
    await expect(load()).rejects.toThrow();
    expect(await load()).toBe('-----BEGIN PRIVATE KEY-----');
    expect(accessSecretVersion).toHaveBeenCalledTimes(2);
  });

  it('rejects an empty secret', async () => {
    const { client } = fakeClient('');
    await expect(createSecretTextLoader(NAME, () => client)()).rejects.toThrow(/empty/);
  });
});
