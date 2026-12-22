import console from 'node:console';
import { execFileSync, spawnSync } from 'node:child_process';
import process from 'node:process';

function run(command, ...args) {
  console.log('+', command, ...args);
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const packages = {
  mobile: 'mobile/',
  api: 'services/api/',
  'refresh-job': 'services/refresh-job/',
  shared: 'packages/shared/',
  e2e: 'e2e/',
};

function areasFor(file) {
  if (file.endsWith('.md')) return ['docs'];
  if (file.startsWith('docs/api/')) return ['api', 'mobile'];
  if (file.startsWith('terraform/')) return ['terraform'];
  if (file.startsWith('db/')) return ['shared'];
  for (const [area, path] of Object.entries(packages)) {
    if (file.startsWith(path)) return [area];
  }
  return ['all'];
}

function changed() {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  let base;
  for (const ref of ['origin/main', 'main']) {
    try {
      base = git('merge-base', ref, 'HEAD').trim();
      break;
    } catch {
      /* Local checkouts can lack remote refs. */
    }
  }
  if (!base) {
    console.warn('No main merge base. Running all checks.');
    return new Set(['all']);
  }
  const paths = [
    git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD'),
    git('diff', '--name-only', '--no-renames', '-z', '--cached'),
    git('diff', '--name-only', '--no-renames', '-z'),
    git('ls-files', '--others', '--exclude-standard', '-z'),
  ]
    .join('')
    .split('\0')
    .filter(Boolean);
  return new Set(paths.flatMap(areasFor));
}

const [scope = 'all', ...extra] = process.argv.slice(2);
if (extra.length || !['all', 'mobile', 'api', 'terraform', '--changed'].includes(scope)) {
  console.error('Usage: pnpm check [mobile|api|terraform|--changed]');
  process.exit(2);
}
const areas = scope === '--changed' ? changed() : new Set([scope]);
const full = areas.has('all');
if (!areas.size) console.log('No changes since the main merge base.');
if (full) {
  run('bash', 'scripts/ci/check.sh', '--local');
} else {
  if (areas.has('docs')) run('pnpm', 'docs:check');
  const selected = Object.keys(packages).filter((name) => areas.has(name));
  if (selected.length) {
    run('pnpm', 'lint');
    // pnpm's leading ellipsis selects the package and its transitive dependents.
    const filters = selected.flatMap((name) => ['--filter', '...@chidock/' + name]);
    for (const task of ['typecheck', 'test']) run('pnpm', ...filters, 'run', task);
    if (selected.some((name) => ['shared', 'api', 'refresh-job'].includes(name)))
      run('pnpm', 'db:test');
  }
}
if (full || areas.has('terraform')) {
  delete process.env.TF_DATA_DIR;
  run('bash', 'scripts/ci/test-terraform-check.sh');
  run('sh', 'scripts/ci/terraform-check.sh');
  run('python3', 'terraform/tests/test_state_moves.py');
  if (!full) {
    run('bash', 'terraform/scripts/test-apply.sh');
    run('bash', 'terraform/scripts/test-verify-env.sh');
  }
}
