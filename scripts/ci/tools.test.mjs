import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import process from 'node:process';
import test from 'node:test';

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));

function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'chidock-tools-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file, text = '') => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text, { mode: 0o755 });
  };
  const read = (file) => readFileSync(join(cwd, file), 'utf8');
  const stub = (name, body) => write('bin/' + name, '#!/bin/sh\nset -eu\n' + body + '\n');
  const git = (...args) => execFileSync('git', args, { cwd });
  function run(tool, ...args) {
    const script = manifest.scripts[tool];
    assert.ok(script, 'missing pnpm script ' + tool);
    const [runtime, path] = script.split(' ');
    return spawnSync(runtime, [resolve(path), ...args], {
      cwd,
      encoding: 'utf8',
      env: {
        PATH: join(cwd, 'bin') + ':' + process.env.PATH,
        HOME: cwd,
        TEST_DATABASE_URL: 'unused',
      },
    });
  }
  return { read, write, stub, git, run };
}

test('db:test waits for a disposable database, overrides ambient settings and keeps test failures', (t) => {
  const { stub, run, read } = project(t);
  stub(
    'docker',
    `echo "$*" >> calls
case "$1" in
  run) echo tempdb ;;
  port) echo '127.0.0.1:45678' ;;
  exec) if [ ! -f ready ]; then touch ready; exit 1; fi ;;
  stop) test "$2" = tempdb ;;
  *) exit 8 ;;
esac`,
  );
  stub('sleep', ':');
  stub(
    'pnpm',
    `test "$1" = test:integration
test "$TEST_DATABASE_URL" = postgres://postgres:dev@127.0.0.1:45678/postgres
echo integration >> calls
exit 7`,
  );
  const result = run('db:test');
  assert.equal(result.status, 7, result.stderr);
  assert.match(read('calls'), /^run .*--rm .*127\.0\.0\.1::5432 .*postgis\/postgis:18-3\.6/m);
  assert.match(
    read('calls'),
    /exec tempdb pg_isready.*\nexec tempdb pg_isready.*\nintegration\nstop tempdb\n$/,
  );
});

test('db:test cleans up and never starts tests when the database is unavailable', (t) => {
  const { stub, run, read } = project(t);
  stub(
    'docker',
    `case "$1" in
    run) echo tempdb ;;
    port) echo '127.0.0.1:45678' ;;
    exec) exit 1 ;;
    stop) echo "$2" > stopped ;;
  esac`,
  );
  stub('sleep', ':');
  stub('pnpm', 'exit 9');
  const result = run('db:test');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ready/i);
  assert.equal(read('stopped').trim(), 'tempdb');
});

test('doctor checks versions, workspace installs, Docker and available iOS runtimes without leaking diagnostics', (t) => {
  const { write, run, stub } = project(t);
  const root = { engines: manifest.engines, dependencies: { example: '1' } };
  write('package.json', JSON.stringify(root));
  for (const dir of ['mobile', 'services/api', 'services/refresh-job', 'e2e', 'packages/shared'])
    write(dir + '/package.json', '{}');
  stub('pnpm', 'echo ' + manifest.engines.pnpm);
  stub('git', 'exit 0');
  stub('terraform', 'echo "Terraform v1.17.1"');
  stub('docker', 'echo private-detail >&2; exit 1');
  for (const name of ['pod', 'watchman', 'xcodebuild', 'rsync', 'python3'])
    stub(name, 'echo installed');
  stub(
    'xcrun',
    `echo '{"runtimes":[{"name":"iOS 26.1","isAvailable":false},{"name":"iOS 18","isAvailable":true}]}'`,
  );
  const bad = run('doctor');
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /FAIL.*dependencies/);
  assert.match(bad.stdout, /FAIL.*Docker/);
  assert.match(bad.stdout, /FAIL.*iOS/);
  assert.doesNotMatch(bad.stdout + bad.stderr, /private-detail/);
  stub('docker', 'echo 29.0');
  stub('xcrun', `echo '{"runtimes":[{"name":"iOS 26.1","isAvailable":true}]}'`);
  write('node_modules/example/package.json', '{}');
  const ok = run('doctor');
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  stub('pnpm', 'echo 10.0.0');
  assert.match(run('doctor').stdout, /FAIL.*pnpm/);
});

test('plan:new uses the template and next free ID for each index and leaves Git alone', (t) => {
  const { write, read, run } = project(t);
  const base = 'docs/exec-plans/';
  write(base + 'TEMPLATE.md', readFileSync(base + 'TEMPLATE.md', 'utf8'));
  write(base + 'README.md', '# Plans\n\n| [EP-12](EP-12-old.md) | Old | merged | — |\n');
  write(base + 'frontend/README.md', '# Plans\n\n| [FE-02](FE-02-old.md) | Old | merged | — |\n');
  write(base + 'EP-13-local.md', 'preserve');
  assert.equal(run('plan:new', 'Plan a trip').status, 0);
  const ep = read(base + 'EP-14-plan-a-trip.md');
  assert.match(ep, /^# EP-14 — Plan a trip/);
  assert.match(ep, /codex\/ep-14-plan-a-trip/);
  assert.match(ep, /## Checkpoints/);
  assert.match(read(base + 'README.md'), /\[EP-14\]\(EP-14-plan-a-trip.md\).*planned/);
  assert.equal(read(base + 'EP-13-local.md'), 'preserve');
  assert.equal(run('plan:new', '--frontend', 'Save commute').status, 0);
  assert.match(read(base + 'frontend/README.md'), /FE-03-save-commute.md/);
  const before = read(base + 'README.md');
  for (const arg of ['', '..', '--oops', 'invalid\nrow', 'broken | table'])
    assert.notEqual(run('plan:new', arg).status, 0);
  assert.equal(read(base + 'README.md'), before);
});

test('check selects scopes, stops on failures and never deploys', (t) => {
  const { stub, run } = project(t);
  stub('pnpm', 'echo "$*"; if [ "$1" = fail ]; then exit 3; fi');
  const mobile = run('check', 'mobile');
  assert.equal(mobile.status, 0, mobile.stderr);
  assert.match(mobile.stdout, /mobile.*typecheck/);
  assert.match(mobile.stdout, /mobile.*test/);
  assert.doesNotMatch(mobile.stdout, /db:test|test:deployed|deploy:dev/);
  assert.match(run('check', 'api').stdout, /db:test/);
  assert.notEqual(run('check', 'bogus').status, 0);
  stub('pnpm', 'echo "$*"; exit 3');
  assert.equal(run('check', 'mobile').status, 3);
});

test('check --changed includes branch commits, staged, unstaged and untracked paths and shared consumers', (t) => {
  const { stub, write, git, run } = project(t);
  git('init', '-q', '-b', 'main');
  const commit = () =>
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.org', 'commit', '-qm', 'fixture');
  write('mobile/old.ts');
  git('add', 'mobile');
  commit();
  git('switch', '-qc', 'work');
  git('rm', '-q', 'mobile/old.ts');
  commit();
  stub('pnpm', 'echo "$*"');
  git('add', 'bin');
  commit();
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  write('mobile/page.ts');
  git('add', 'mobile');
  commit();
  write('services/api/new.ts');
  git('add', 'services');
  write('mobile/page.ts', 'edited');
  write('services/refresh-job/new.ts');
  const result = run('check', '--changed');
  assert.equal(result.status, 0, result.stderr);
  for (const pkg of ['mobile', 'api', 'refresh-job']) assert.match(result.stdout, new RegExp(pkg));
  assert.doesNotMatch(result.stdout, /terraform-check/);
  git('add', '.');
  commit();
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  write('packages/shared/domain.ts');
  const shared = run('check', '--changed');
  assert.match(shared.stdout, /\.\.\.@chidock\/shared|@chidock\/mobile/);
  assert.match(shared.stdout, /db:test/);
});

test('check runs full checks for unknown inputs and confines Terraform checks to mocked suites', (t) => {
  const { write, stub, run, git } = project(t);
  git('init', '-q', '-b', 'main');
  for (const path of ['check.sh', 'test-terraform-check.sh', 'terraform-check.sh'])
    write('scripts/ci/' + path, 'echo "$0 $*"');
  for (const name of ['test-apply', 'test-verify-env'])
    write('terraform/scripts/' + name + '.sh', 'echo "$0"');
  stub('python3', 'echo "$*"');
  stub('pnpm', 'echo "$*"');
  const tf = run('check', 'terraform');
  assert.equal(tf.status, 0, tf.stderr);
  assert.match(tf.stdout, /test_state_moves.py/);
  assert.match(tf.stdout, /terraform-check.sh/);
  assert.doesNotMatch(tf.stdout, /db:test|deploy:dev|scripts\/apply.sh/);
  for (const args of [[], ['--changed']]) {
    const all = run('check', ...args);
    assert.equal(all.status, 0, all.stderr);
    assert.match(all.stdout, /ci\/check.sh --local/);
    assert.match(all.stdout, /terraform-check.sh/);
  }
});

test('CI exercises the tooling tests and local checks use isolated PostGIS', () => {
  const checks = readFileSync('scripts/ci/check.sh', 'utf8');
  assert.match(checks, /node --test scripts\/ci\/tools.test.mjs/);
  assert.match(checks, /pnpm db:test/);
  assert.match(checks, /pnpm test:integration/);
});
