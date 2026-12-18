import { spawnSync } from 'node:child_process';
import path from 'node:path';

const repoRoot = path.resolve(__dirname, '../../..');
const eslint = path.join(repoRoot, 'node_modules/.bin/eslint');

function lint(source: string, filename: string) {
  const result = spawnSync(eslint, ['--stdin', '--stdin-filename', filename], {
    cwd: repoRoot,
    input: source,
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  return result;
}

test('allows a component to import a utility', () => {
  const result = lint("import '@/utils/format';\n", 'mobile/src/components/map/sample.ts');
  expect(result.status).toBe(0);
});

test('allows a store to import a service', () => {
  const result = lint("import '@/services/locationService';\n", 'mobile/src/stores/sample.ts');
  expect(result.status).toBe(0);
});

test('allows the storage adapter to use Zustand persistence types', () => {
  const result = lint(
    "import type { PersistStorage } from 'zustand/middleware'; export type Storage = PersistStorage<string>;",
    'mobile/src/services/storage/sample.ts',
  );
  expect(result.status).toBe(0);
});

test.each([
  ['a store importing a hook', "import '@/hooks/useSnapshotAge';\n", 'mobile/src/stores/sample.ts'],
  ['a service importing navigation', "import 'expo-router';\n", 'mobile/src/services/example.ts'],
  [
    'an API service importing a store',
    "import '@/stores/snapshotStore';\n",
    'mobile/src/services/api/sample.ts',
  ],
  ['a service creating Zustand state', "import 'zustand';\n", 'mobile/src/services/api/sample.ts'],
  [
    'a utility importing a store through a relative path',
    "import '../../stores/journeyStore';\n",
    'mobile/src/utils/map/sample.ts',
  ],
  [
    'deeply nested source importing a test',
    "import '../../../../test/fixtures/trip';\n",
    'mobile/src/services/api/nested/sample.ts',
  ],
  [
    'a component importing a screen through a nested relative path',
    "import '../../screens/home/HomeScreen';\n",
    'mobile/src/components/map/sample.ts',
  ],
  [
    'a utility importing a component through a nested relative path',
    "import '../../components/map/MapCanvas';\n",
    'mobile/src/utils/map/sample.ts',
  ],
  [
    'application source importing a test through a nested relative path',
    "import '../../../test/fixtures/trip';\n",
    'mobile/src/screens/results/sample.ts',
  ],
  [
    'a component importing a screen through the alias',
    "import '@/screens/home/HomeScreen';\n",
    'mobile/src/components/map/sample.ts',
  ],
])('rejects %s', (_name, source, filename) => {
  const result = lint(source, filename);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('no-restricted-imports');
});
