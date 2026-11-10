// Writes the staged root package.json: the Google Node.js buildpack selects pnpm from
// engines.pnpm and needs an exact version.
// Usage: node stage-manifest.mjs <source-package.json> <target-package.json>
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const [source, target] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(source, 'utf8'));
const match = /^pnpm@(\d+\.\d+\.\d+)(\+.*)?$/.exec(manifest.packageManager ?? '');
if (!match) {
  process.stderr.write('stage-build-context: error: packageManager must be pnpm@<x.y.z>\n');
  process.exit(1);
}
manifest.engines = { ...manifest.engines, node: '24.x', pnpm: match[1] };
writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n');
