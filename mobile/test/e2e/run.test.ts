import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve(__dirname, '../../e2e/run.sh');
const STEPS = "echo 'Launch app... COMPLETED'; echo 'Tap on Navy Pier... COMPLETED'";
// An installed Maestro here keeps the install script from downloading one.
const MAESTRO = '.cache/chidock/maestro-2.14.0/bin/maestro';
const FLOWS = ['dropoff-fills-up', 'end-trip-early', 'full-ride', 'reopen-during-ride'];

let bin: string;

function stub(name: string, body: string) {
  fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
}

function options() {
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ''}`,
    HOME: bin,
    TMPDIR: bin,
    APP_ENV: 'production',
  };
  return { encoding: 'utf8' as const, env };
}

const run = (...args: string[]) => spawnSync('bash', [SCRIPT, ...args], options());
const results = (stdout: string) => stdout.split('\n').filter((line) => /^(PASS|FAIL) /.test(line));
const simulatorCalls = () => fs.readFileSync(path.join(bin, 'calls'), 'utf8');
const leftovers = () => fs.readdirSync(bin).filter((name) => name.startsWith('chidock-maestro'));

beforeEach(() => {
  bin = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-'));
  fs.mkdirSync(path.join(bin, path.dirname(MAESTRO)), { recursive: true });
  stub(
    'xcodebuild',
    `echo "$APP_ENV $EXPO_OVERRIDE_METRO_CONFIG" > '${bin}/build-settings'; echo "$*" > '${bin}/build-arguments'`,
  );
  stub('uname', 'echo this-mac');
  // Stands in for expo prebuild when this checkout has no iOS project.
  stub('pnpm', 'exit 0');
  stub('xcrun', `echo "$*" >> '${bin}/calls'; [ "$2" != create ] || echo SIM-1`);
  // Keeps the tests from opening the real Simulator app.
  stub('open', `echo "$*" > '${bin}/opened'`);
  stub(MAESTRO, STEPS);
});

afterEach(() => fs.rmSync(bin, { recursive: true, force: true }));

test('passing flows print only their names and step counts, and delete the simulator', () => {
  const { status, stdout, stderr } = run();

  expect(stderr).toBe('');
  expect(status).toBe(0);
  expect(results(stdout)).toEqual(FLOWS.map((flow) => `PASS ${flow} after 2 steps`));
  expect(stdout).not.toContain('Navy');
  expect(simulatorCalls()).toContain('simctl delete SIM-1');
  expect(leftovers()).toEqual([]);
});

test('the build is always a development build with the stubs', () => {
  run();

  const settings = fs.readFileSync(path.join(bin, 'build-settings'), 'utf8').trim();
  expect(settings).toBe(`development ${path.resolve(SCRIPT, '../metro.config.js')}`);
});

test('the build covers only this Mac and reuses compiled code', () => {
  run();

  const buildArguments = fs.readFileSync(path.join(bin, 'build-arguments'), 'utf8');
  expect(buildArguments).toContain('ARCHS=this-mac');
  expect(buildArguments).toContain('COMPILATION_CACHE_ENABLE_CACHING=YES');
  expect(buildArguments).toContain(`COMPILATION_CACHE_CAS_PATH=${bin}/.cache/chidock/`);
});

test('a failing flow is named without its error, and the other flows still run', () => {
  const failure = "echo 'Element not found: Navy Pier' >&2; exit 1";
  stub(MAESTRO, `${STEPS}; case "$*" in *end-trip-early*) ${failure};; esac`);
  const { status, stdout, stderr } = run();

  expect(status).toBe(1);
  expect(results(stdout)).toEqual(
    FLOWS.map((flow) => `${flow === 'end-trip-early' ? 'FAIL' : 'PASS'} ${flow} after 2 steps`),
  );
  expect(stdout + stderr).not.toContain('Navy');
  expect(simulatorCalls()).toContain('simctl delete SIM-1');
  expect(leftovers()).toEqual([]);
});

test.each([
  [['--skip-build', 'full-ride'], ['full-ride']],
  [
    ['full-ride', 'end-trip-early', '--skip-build'],
    ['full-ride', 'end-trip-early'],
  ],
])('%j runs only the named flows and reuses the build', (args, flows) => {
  const { status, stdout } = run(...args);

  expect(status).toBe(0);
  expect(results(stdout)).toEqual(flows.map((flow) => `PASS ${flow} after 2 steps`));
  expect(fs.existsSync(path.join(bin, 'build-settings'))).toBe(false);
});

test('the simulator is shown unless the run is headless', () => {
  const opened = path.join(bin, 'opened');

  run('--headless', '--skip-build', 'full-ride');
  expect(fs.existsSync(opened)).toBe(false);

  run('--skip-build', 'full-ride');
  expect(fs.readFileSync(opened, 'utf8')).toContain('SIM-1');
});

test('an unknown flow name stops before the build and lists the flows', () => {
  const { status, stderr } = run('no-such-flow');

  expect(status).toBe(2);
  for (const flow of FLOWS) expect(stderr).toContain(flow);
  expect(fs.existsSync(path.join(bin, 'build-settings'))).toBe(false);
});

test.each([
  ['is killed by it', 'exec sleep 60'],
  ['handles it and exits', "trap 'kill $!; exit 130' INT; sleep 60 & wait"],
])('Ctrl-C stops every flow and cleans up when Maestro %s', async (_, wait) => {
  const pidFile = path.join(bin, 'maestro-pid');
  const secondFlow = path.join(bin, 'second-flow');
  stub(
    MAESTRO,
    `[ ! -f '${pidFile}' ] || { touch '${secondFlow}'; exit 0; }; echo $$ > '${pidFile}'; ${wait}`,
  );
  // Ctrl-C signals the whole process group.
  const child = spawn('bash', [SCRIPT], { ...options(), detached: true });
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  while (child.exitCode === null && !fs.existsSync(pidFile)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  process.kill(-child.pid!, 'SIGINT');

  await closed;
  expect(child.exitCode).not.toBe(0);
  expect(() => process.kill(Number(fs.readFileSync(pidFile, 'utf8')), 0)).toThrow();
  expect(fs.existsSync(secondFlow)).toBe(false);
  expect(simulatorCalls()).toContain('simctl delete SIM-1');
  expect(leftovers()).toEqual([]);
});

test('a failed app build prints what Xcode reported', () => {
  stub('xcodebuild', "echo 'compiling ChiDock'; echo 'error: missing module' >&2; exit 65");
  const { status, stderr } = run();

  expect(status).toBe(1);
  expect(stderr).toContain('compiling ChiDock');
  expect(stderr).toContain('error: missing module');
});
