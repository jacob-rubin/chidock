import { exportPKCS8, exportSPKI, generateKeyPair } from 'jose';

export interface TestKeys {
  privatePem: string;
  publicPem: string;
}

let keys: Promise<TestKeys> | undefined;

/** One ES256 key pair per test file, standing in for Apple's .p8 key. */
export function testKeys(): Promise<TestKeys> {
  keys ??= generateKeyPair('ES256', { extractable: true }).then(
    async ({ privateKey, publicKey }) => ({
      privatePem: await exportPKCS8(privateKey),
      publicPem: await exportSPKI(publicKey),
    }),
  );
  return keys;
}

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
