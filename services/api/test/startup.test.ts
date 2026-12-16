import type { AddressInfo } from 'node:net';

import { describe, expect, it } from 'vitest';

import { AllowAllAppCheckVerifier, FirebaseAppCheckVerifier } from '../src/appCheck.js';
import { loadConfig } from '../src/config.js';
import { appCheckVerifier, listeningPort } from '../src/startup.js';

const bound: AddressInfo = { address: '0.0.0.0', family: 'IPv4', port: 4321 };

describe('listeningPort', () => {
  it('returns the bound port', () => {
    expect(listeningPort(bound, 8080)).toBe(4321);
  });

  it('falls back when address() is null or a pipe path', () => {
    expect(listeningPort(null, 8080)).toBe(8080);
    expect(listeningPort('/tmp/chidock.sock', 8080)).toBe(8080);
  });
});

describe('appCheckVerifier', () => {
  it('uses Firebase when enforcement is on', () => {
    const config = loadConfig({ GCP_PROJECT_ID: 'demo-chidock' });
    expect(appCheckVerifier(config)).toBeInstanceOf(FirebaseAppCheckVerifier);
  });

  it('allows every token when enforcement is off', () => {
    const config = loadConfig({ APP_CHECK_ENFORCED: 'false' });
    expect(appCheckVerifier(config)).toBeInstanceOf(AllowAllAppCheckVerifier);
  });
});
