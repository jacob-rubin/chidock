import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const testRoot = path.resolve(__dirname, '../..');

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return testFiles(full);
    }
    return /\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

// jest-expo's environment skips Expo's lazy globals (fetch, structuredClone) at
// teardown. Jest's plain node environment reads them and fails the suite on Node 24.
test('no test file overrides the jest-expo test environment', () => {
  const overrides = testFiles(testRoot)
    .filter((file) => /^\s*\*\s*@jest-environment\b/m.test(readFileSync(file, 'utf8')))
    .map((file) => path.relative(testRoot, file));

  expect(overrides).toEqual([]);
});
