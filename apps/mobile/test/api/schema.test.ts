/**
 * @jest-environment node
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const appRoot = path.resolve(__dirname, '../..');

test('src/api/schema.d.ts is generated from docs/api/openapi.json', () => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'chidock-schema-'));
  try {
    const generatedPath = path.join(scratch, 'schema.d.ts');
    execFileSync(
      path.join(appRoot, 'node_modules/.bin/openapi-typescript'),
      ['../../docs/api/openapi.json', '-o', generatedPath],
      { cwd: appRoot, stdio: 'pipe' },
    );
    const generated = readFileSync(generatedPath, 'utf8');
    const committed = readFileSync(path.join(appRoot, 'src/api/schema.d.ts'), 'utf8');

    if (committed !== generated) {
      throw new Error(
        'src/api/schema.d.ts is out of date: run pnpm --filter @chidock/mobile run api:types',
      );
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
