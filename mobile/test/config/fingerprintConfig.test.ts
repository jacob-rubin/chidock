import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const mobileRoot = path.resolve(__dirname, '../..');
const prodPlistPath = path.join(mobileRoot, 'firebase/prod/GoogleService-Info.plist');
const projectId = '11111111-2222-3333-4444-555555555555';

function computeIosFingerprint(env: Record<string, string | undefined>): string {
  const script = `
    const fp = require('expo/fingerprint');
    fp.createFingerprintAsync(${JSON.stringify(mobileRoot)}, { platforms: ['ios'] })
      .then((result) => process.stdout.write(result.hash));
  `;
  return execFileSync(process.execPath, ['-e', script], {
    cwd: mobileRoot,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  }).trim();
}

describe('OTA runtime fingerprint stability', () => {
  test('matches between Codemagic release builds and GitHub Actions OTA publishes', () => {
    const hadProdPlist = existsSync(prodPlistPath);
    try {
      const ciHash = computeIosFingerprint({
        APP_ENV: 'production',
        EAS_PROJECT_ID: projectId,
        IOS_BUILD_NUMBER: undefined,
      });

      if (!hadProdPlist) {
        mkdirSync(path.dirname(prodPlistPath), { recursive: true });
        writeFileSync(
          prodPlistPath,
          '<plist><dict><key>BUNDLE_ID</key><string>com.jacobrubin.chidock</string><key>API_KEY</key><string>prod-fake-key</string></dict></plist>',
        );
      }

      const codemagicHash = computeIosFingerprint({
        APP_ENV: 'production',
        EAS_PROJECT_ID: projectId,
        IOS_BUILD_NUMBER: '42',
      });

      expect(codemagicHash).toMatch(/^[a-f0-9]{40}$/);
      expect(codemagicHash).toBe(ciHash);
    } finally {
      if (!hadProdPlist) {
        rmSync(prodPlistPath, { force: true });
      }
    }
  });
});
