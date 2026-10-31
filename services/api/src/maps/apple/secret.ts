import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

/** The one Secret Manager call the API makes. */
export interface SecretAccessClient {
  accessSecretVersion(request: {
    name: string;
  }): Promise<[{ payload?: { data?: Uint8Array | string | null } | null }, ...unknown[]]>;
}

const defaultClient = (): SecretAccessClient => new SecretManagerServiceClient();

/**
 * Returns a loader that reads a secret version's text on first use and caches it. The client is
 * created lazily so startup never touches Secret Manager.
 */
export function createSecretTextLoader(
  name: string,
  createClient: () => SecretAccessClient = defaultClient,
): () => Promise<string> {
  let client: SecretAccessClient | undefined;
  let text: Promise<string> | undefined;

  const read = async (): Promise<string> => {
    client ??= createClient();
    const [version] = await client.accessSecretVersion({ name });
    const data = version.payload?.data;
    const value = typeof data === 'string' ? data : Buffer.from(data ?? []).toString('utf8');
    if (value.trim() === '') throw new Error('Secret version is empty');
    return value;
  };

  return () => {
    text ??= read().catch((error: unknown) => {
      text = undefined;
      throw error;
    });
    return text;
  };
}
