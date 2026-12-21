import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.resolve(__dirname, '../../scripts/simulate-trip.sh');
const LOOP = '41.8781,-87.6298';
const PICKUP = '41.8807,-87.6411';

/** Runs the script with a fake xcrun first on PATH that records its arguments. */
function simulate(args: string[], env: Record<string, string> = {}) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'simulate-trip-'));
  const recorded = path.join(bin, 'args');
  fs.writeFileSync(path.join(bin, 'xcrun'), `#!/bin/sh\nprintf '%s\\n' "$@" > '${recorded}'\n`, {
    mode: 0o755,
  });
  const result = spawnSync('bash', [script, ...args], {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, ...env },
    encoding: 'utf8',
  });
  const xcrun = fs.existsSync(recorded)
    ? fs.readFileSync(recorded, 'utf8').trim().split('\n')
    : null;
  fs.rmSync(bin, { recursive: true, force: true });
  return { ...result, xcrun };
}

test('moves the booted simulator along the waypoints at about cycling speed, silently', () => {
  const { status, stdout, xcrun } = simulate([LOOP, PICKUP]);

  expect(status).toBe(0);
  expect(stdout).toBe('');
  expect(xcrun).toEqual(['simctl', 'location', 'booted', 'start', '--speed=6', LOOP, PICKUP]);
});

test('SIMULATE_SPEED sets the speed in metres per second', () => {
  const { xcrun } = simulate([LOOP, PICKUP], { SIMULATE_SPEED: '1.4' });

  expect(xcrun).toContain('--speed=1.4');
});

test('needs at least two waypoints', () => {
  const { status, stderr, xcrun } = simulate([LOOP]);

  expect(status).toBe(64);
  expect(stderr).toContain('usage: simulate-trip.sh');
  expect(xcrun).toBeNull();
});

test('rejects a malformed waypoint or speed without printing coordinates', () => {
  const badPoint = simulate([LOOP, '41.88;-87.64']);
  const badSpeed = simulate([LOOP, PICKUP], { SIMULATE_SPEED: 'fast' });

  expect(badPoint.status).toBe(64);
  expect(badPoint.stderr).not.toContain('41.88');
  expect(badPoint.xcrun).toBeNull();
  expect(badSpeed.status).toBe(64);
  expect(badSpeed.xcrun).toBeNull();
});
