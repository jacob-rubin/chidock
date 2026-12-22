import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

const manifest = (dir) => JSON.parse(readFileSync(dir + '/package.json', 'utf8'));
const { engines } = manifest('.');
const areas = process.argv.slice(2);
if (areas.length > 1 || (areas.length && !['mobile', 'api', 'terraform'].includes(areas[0]))) {
  console.error('Usage: pnpm run doctor [mobile|api|terraform]');
  process.exit(2);
}
const includes = (area) => !areas.length || areas[0] === area;

function probe(command, ...args) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  return result.status === 0 ? result.stdout.trim() : '';
}

function check(label, ok, hint) {
  console.log(ok ? 'PASS ' + label : 'FAIL ' + label + ' — ' + hint);
  if (!ok) process.exitCode = 1;
}

function installed(dir) {
  const pkg = manifest(dir);
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).every(
    (name) =>
      existsSync(dir + '/node_modules/' + name + '/package.json') ||
      existsSync('node_modules/' + name + '/package.json'),
  );
}

function hasRuntime() {
  try {
    return JSON.parse(probe('xcrun', 'simctl', 'list', 'runtimes', '--json')).runtimes.some(
      (r) => r.isAvailable && Number(/^iOS (\d+)/.exec(r.name)?.[1]) >= 26,
    );
  } catch {
    return false;
  }
}

check(
  'Node ' + engines.node,
  Number(process.versions.node.split('.')[0]) >= Number(engines.node.slice(2)),
  'Select a supported Node version with nvm.',
);
check(
  'pnpm ' + engines.pnpm,
  probe('pnpm', '--version') === engines.pnpm,
  'Use the packageManager version from package.json.',
);
const projects = ['.', 'packages/shared', 'services/api', 'services/refresh-job', 'mobile', 'e2e'];
const missing = projects.filter((dir) => !installed(dir));
check(
  'Workspace dependencies',
  !missing.length,
  'Run pnpm install from the root. Missing in ' + missing.join(', '),
);
if (includes('api')) {
  check(
    'Docker engine',
    probe('docker', 'info', '--format', '{{.ServerVersion}}'),
    'Check Docker is running and its socket is accessible.',
  );
}
if (includes('terraform')) {
  const version = probe('terraform', 'version').match(/Terraform v(\d+)\.(\d+)/);
  check(
    'Terraform >=1.11',
    version && (+version[1] > 1 || (+version[1] === 1 && +version[2] >= 11)),
    'Install the Terraform version used by CI.',
  );
  check('Python 3', probe('python3', '--version'), 'Install Python 3.');
  check('rsync', probe('rsync', '--version'), 'Install rsync.');
  check(
    'Git history',
    ['077a799', 'ab8b615'].every(
      (ref) => spawnSync('git', ['cat-file', '-e', ref + '^{commit}']).status === 0,
    ),
    'Fetch the baseline commits for the history suite.',
  );
}
if (includes('mobile')) {
  check('Xcode', probe('xcodebuild', '-version'), 'Select the full Xcode developer directory.');
  check('CocoaPods', probe('pod', '--version'), 'Install CocoaPods.');
  check('Watchman', probe('watchman', '--version'), 'Install Watchman for Fast Refresh.');
  check(
    'iOS 26+ simulator runtime',
    hasRuntime(),
    'Check Simulator access and installed Xcode runtimes.',
  );
}
