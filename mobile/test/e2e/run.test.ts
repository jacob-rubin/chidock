import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve(__dirname, '../../e2e/run.sh');
// Reports every flow the way Maestro does, including the screen text it quotes after a failure.
const RUN_FLOWS = `
echo 'Tap on Navy Pier... COMPLETED'
for argument in "$@"; do
  case "$argument" in
    *"$FAILING_FLOW.yaml") echo "[Failed] $FAILING_FLOW (2s) (Element not found: Navy Pier)" ;;
    *.yaml) echo "[Passed] $(basename "$argument" .yaml) (1s)" ;;
  esac
done
[ "$FAILING_FLOW" = none ]`;
// An installed Maestro here keeps the install script from downloading one.
const MAESTRO = '.cache/chidock/maestro-2.14.0/bin/maestro';
const FLOWS = [
  'dropoff-fills-up',
  'end-trip-early',
  'full-ride',
  'reopen-during-ride',
  'saved-places',
  'typed-address',
];

let bin: string;
let failingFlow: string;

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
    FAILING_FLOW: failingFlow,
  };
  return { encoding: 'utf8' as const, env };
}

const run = (...args: string[]) => spawnSync('bash', [SCRIPT, ...args], options());
const results = (stdout: string) => stdout.split('\n').filter((line) => line.startsWith('['));
const passed = (flow: string) => `[Passed] ${flow} (1s)`;
const simulatorCalls = () => fs.readFileSync(path.join(bin, 'calls'), 'utf8');
const leftovers = () => fs.readdirSync(bin).filter((name) => name.startsWith('chidock-maestro'));

beforeEach(() => {
  failingFlow = 'none';
  bin = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-run-'));
  fs.mkdirSync(path.join(bin, path.dirname(MAESTRO)), { recursive: true });
  stub(
    'xcodebuild',
    `echo "$APP_ENV $EXPO_OVERRIDE_METRO_CONFIG" > '${bin}/build-settings'; echo "$*" > '${bin}/build-arguments'`,
  );
  stub('uname', 'echo this-mac');
  stub('pkill', 'exit 1');
  // Stands in for expo prebuild when this checkout has no iOS project.
  stub('pnpm', 'exit 0');
  stub('xcrun', `echo "$*" >> '${bin}/calls'; [ "$2" != create ] || echo SIM-1`);
  // Keeps the tests from opening the real Simulator app.
  stub('open', `echo "$*" > '${bin}/opened'`);
  stub(MAESTRO, `echo started >> '${bin}/sessions'; ${RUN_FLOWS}`);
});

afterEach(() => fs.rmSync(bin, { recursive: true, force: true }));

test('passing flows print only their names and times, and delete the simulator', () => {
  const { status, stdout, stderr } = run();

  expect(stderr).toBe('');
  expect(status).toBe(0);
  expect(results(stdout)).toEqual(FLOWS.map(passed));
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

test('all flows share one Maestro session', () => {
  run();

  expect(fs.readFileSync(path.join(bin, 'sessions'), 'utf8')).toBe('started\n');
});

test('the simulator boots while the app builds', () => {
  stub('xcodebuild', `echo 'build the app' >> '${bin}/calls'`);
  run();

  const order = ['simctl boot SIM-1', 'build the app', 'simctl bootstatus', 'simctl install'];
  const positions = order.map((call) => simulatorCalls().indexOf(call));
  expect(positions).not.toContain(-1);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
});

test('a failing flow is named without its error, and the other flows still run', () => {
  failingFlow = 'end-trip-early';
  const { status, stdout, stderr } = run();

  expect(status).toBe(1);
  expect(results(stdout)).toEqual(
    FLOWS.map((flow) => (flow === failingFlow ? `[Failed] ${flow} (2s)` : passed(flow))),
  );
  expect(stdout + stderr).not.toContain('Navy');
  expect(simulatorCalls()).toContain('simctl delete SIM-1');
  expect(leftovers()).toEqual([]);
});

test('a run without results fails', () => {
  stub(MAESTRO, 'exit 0');

  expect(run().status).toBe(1);
});

// Maestro's Xcode helper can keep writing logs after Maestro stops.
test('cleanup stops leftover helpers before it deletes the logs', () => {
  const stopped = path.join(bin, 'stopped');
  stub(
    'pkill',
    `for folder in "$@"; do :; done; [ -d "$folder" ] && echo "$folder" > '${stopped}'`,
  );
  run();

  expect(fs.readFileSync(stopped, 'utf8')).toContain('chidock-maestro-');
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
  expect(results(stdout)).toEqual(flows.map(passed));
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
])('Ctrl-C stops the run and cleans up when Maestro %s', async (_, wait) => {
  const pidFile = path.join(bin, 'maestro-pid');
  const maestroPid = () => (fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, 'utf8')) : 0);
  stub(MAESTRO, `echo $$ > '${pidFile}'; ${wait}`);
  // Ctrl-C signals the whole process group.
  const child = spawn('bash', [SCRIPT], { ...options(), detached: true });
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  while (child.exitCode === null && maestroPid() === 0) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  process.kill(-child.pid!, 'SIGINT');

  await closed;
  expect(child.exitCode).not.toBe(0);
  expect(maestroPid()).toBeGreaterThan(0);
  expect(() => process.kill(maestroPid(), 0)).toThrow();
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
