import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  realpathSync,
  utimesSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import test from 'node:test';

const script = resolve('.agents/skills/mobile-ui-check/scripts/sim.sh');

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'chidock sim-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'checkout');
  const other = join(dir, 'other');
  const workspace = 'mobile/ios/ChiDock.xcworkspace';
  const products = 'Build/Products/Debug-iphonesimulator/ChiDock.app';
  const derived = join(dir, 'Library/Developer/Xcode/DerivedData');
  for (const project of [root, other]) {
    const build = join(derived, project === root ? 'ChiDock-A' : 'ChiDock-B');
    mkdirSync(join(project, workspace), { recursive: true });
    mkdirSync(join(build, products), { recursive: true });
    writeFileSync(join(build, 'info.plist'), join(project, workspace));
  }
  const otherApp = join(derived, 'ChiDock-B', products);
  utimesSync(otherApp, 1, 1);
  function stub(name, code) {
    writeFileSync(join(dir, name), '#!/bin/bash\nset -eu\n' + code, { mode: 0o755 });
  }
  stub('plutil', 'cat "$6"');
  stub(
    'curl',
    `
    printf 'HTTP/1.1 200 OK\\r\\nx-react-native-project-root: %s\\r\\n\\r\\n%s' \
      "\${METRO:-\${PWD// /%20}/mobile}" "\${BODY:-packager-status:running}"
  `,
  );
  stub(
    'xcrun',
    `
    case "$2" in
      list) echo '    ChiDock UI check (AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA) (Shutdown)'
            if [ -f "$HOME/list" ]; then cat "$HOME/list"; fi ;;
      create) id=$(node -p "require('crypto').randomUUID().toUpperCase()")
              echo "    $3 ($id) (Booted)" >> "$HOME/list"
              echo "$id" ;;
      install) [[ "$4" == */ChiDock-A/* ]] || exit 3 ;;
      terminate) if [ -n "\${ERROR:-}" ]; then echo "$ERROR" >&2; exit 1; fi ;;
      get_app_container) echo "$HOME/data" ;;
      delete) if grep -Fq "($3)" "$HOME/list" 2>/dev/null; then
                echo owned >> "$HOME/deleted"
              else echo unrelated >> "$HOME/deleted"; fi ;;
      bootstatus|spawn|openurl|shutdown|ui) ;;
      *) exit 4 ;;
    esac
  `,
  );
  function run(args, env = {}, cwd = root) {
    return spawnSync(script, args, {
      cwd,
      encoding: 'utf8',
      env: { PATH: dir + ':' + process.env.PATH, HOME: dir, TMPDIR: dir, ...env },
    });
  }
  function start() {
    const result = run(['start']);
    assert.equal(result.status, 0, result.stderr);
    return { CHIDOCK_SIM_RUN: result.stdout.trim() };
  }
  return { dir, other, run, start, derived };
}

test('rejects unrelated servers and Metro from another project before creating a device', (t) => {
  const { run, dir } = fixture(t);
  for (const env of [{ BODY: 'ok' }, { METRO: '/wrong/mobile' }]) {
    assert.match(run(['start'], env).stderr, /Metro/);
  }
  assert.ok(!existsSync(join(dir, 'list')));
});

test('installs only the current workspace build and refuses a missing one', (t) => {
  const { derived, run, start } = fixture(t);
  utimesSync(join(derived, 'ChiDock-A/Build/Products/Debug-iphonesimulator/ChiDock.app'), 0, 0);
  start();
  rmSync(join(derived, 'ChiDock-A'), { recursive: true });
  assert.match(run(['start']).stderr, /pnpm ios/);
});

test('only the creating run and checkout can operate on a simulator', (t) => {
  const { run, start, other, dir } = fixture(t);
  run(['stop']);
  assert.ok(!existsSync(join(dir, 'deleted')));
  const a = start();
  const b = start();
  assert.notDeepEqual(a, b);
  assert.notEqual(run(['stop'], a, other).status, 0);
  assert.notEqual(run(['text', 'largest'], { CHIDOCK_SIM_RUN: '../bad' }).status, 0);
  assert.equal(run(['stop'], a).status, 0);
  run(['stop'], a);
  assert.equal(run(['text', 'largest'], b).status, 0);
  assert.equal(run(['stop'], b).status, 0);
  assert.equal(readFileSync(join(dir, 'deleted'), 'utf8'), 'owned\nowned\n');
});

test('invalid seed data never appears in diagnostics', (t) => {
  const { dir, run, start } = fixture(t);
  const env = start();
  const seed = join(dir, 'seed.json');
  for (const data of [
    '{"PRIVATE_MARKER":bad}',
    JSON.stringify({ PRIVATE_MARKER: 'x'.repeat(1025) }),
    '[]',
  ]) {
    writeFileSync(seed, data);
    const result = run(['seed', seed], env);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stderr + result.stdout, /PRIVATE_MARKER/);
  }
});

test('unexpected termination failures leave storage intact, an already stopped app can be seeded', (t) => {
  const { dir, run, start } = fixture(t);
  const env = start();
  const seed = join(dir, 'seed.json');
  const manifest = join(
    dir,
    'data/Library/Application Support/com.jacobrubin.chidock/RCTAsyncLocalStorage_V1/manifest.json',
  );
  writeFileSync(seed, '{"demo":true}');
  assert.notEqual(run(['seed', seed], { ...env, ERROR: 'Service disconnected' }).status, 0);
  assert.ok(!existsSync(manifest));
  assert.equal(run(['seed', seed], { ...env, ERROR: 'No such process' }).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(manifest, 'utf8')), { demo: 'true' });
});
