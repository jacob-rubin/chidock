// Run with: node --test .codex/hooks/run-notes.test.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';

const hook = fileURLToPath(new URL('run-notes.mjs', import.meta.url));
const DENIED = 'watchman: Operation not permitted\n';

function session(t) {
  const dir = mkdtempSync(join(tmpdir(), 'chidock-hook-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const raw = (input) => {
    const env = { ...process.env, TMPDIR: dir };
    const result = spawnSync(process.execPath, [hook], { input, encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const send = (response, { turn = 't1', id = 's1', command = 'true' } = {}) =>
    raw(
      JSON.stringify({
        session_id: id,
        turn_id: turn,
        tool_name: 'Bash',
        tool_input: { command },
        tool_response: response,
      }),
    );
  return { dir, raw, send };
}

test('reminds once, on the second setup error in a turn', (t) => {
  const { send } = session(t);
  assert.equal(send(DENIED), '');
  const { hookSpecificOutput } = JSON.parse(send('zsh:1: no matches found: scripts/setup*\n'));
  assert.equal(hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(hookSpecificOutput.additionalContext, /\$run-notes/);
  assert.equal(send(DENIED), '');
});

test('counts each turn and session separately', (t) => {
  const { send } = session(t);
  assert.equal(send(DENIED), '');
  assert.equal(send(DENIED, { turn: 't2' }), '');
  assert.equal(send(DENIED, { id: 's2' }), '');
  assert.match(send(DENIED, { turn: 't2' }), /\$run-notes/);
});

test('ignores successful commands and failing tests', (t) => {
  const { send } = session(t);
  for (const response of ['ok', 'FAIL a.test.ts\nTests: 6 failed', 'error TS2769', 'ok']) {
    assert.equal(send(response), '');
  }
});

test('reads structured responses', (t) => {
  const { send } = session(t);
  send({ output: DENIED });
  assert.match(send({ output: DENIED }), /\$run-notes/);
});

test('saves no commands or output', (t) => {
  const { dir, send } = session(t);
  send('secret-place: No such file or directory\n', { command: 'open secret-place' });
  const files = readdirSync(join(dir, 'chidock-run-notes'));
  assert.equal(files.length, 1);
  const saved = files[0] + readFileSync(join(dir, 'chidock-run-notes', files[0]), 'utf8');
  assert.doesNotMatch(saved, /secret-place/);
});

test('stays quiet on unexpected input', (t) => {
  const { raw } = session(t);
  for (const input of ['', 'not json', 'null', '{}']) assert.equal(raw(input), '');
});

test('reading the notes, source and successful diagnostic examples stays quiet', (t) => {
  const { send, dir } = session(t);
  for (const file of ['docs/agents/RUN_NOTES.md', hook, '.codex/hooks/run-notes.test.mjs']) {
    assert.equal(send(readFileSync(file, 'utf8')), '');
  }
  assert.equal(send({ exit_code: 0, output: DENIED }), '');
  assert.equal(send({ exit_code: 0, output: DENIED }), '');
  assert.deepEqual(readdirSync(dir), []);
});

test('a confirmed setup failure prompts once even if the retry succeeds', (t) => {
  const { send } = session(t);
  assert.match(send({ exit_code: 1, output: 'Error: listen EPERM' }), /\$run-notes/);
  assert.equal(send({ exit_code: 0, output: 'ok' }), '');
  assert.equal(send({ exit_code: 1, output: DENIED }), '');
});

test('parallel failures claim the reminder exactly once', async (t) => {
  const { dir } = session(t);
  const results = await Promise.all(
    Array.from(
      { length: 8 },
      () =>
        new Promise((resolve, reject) => {
          const child = spawn(process.execPath, [hook], { env: { ...process.env, TMPDIR: dir } });
          let output = '';
          child.stdout.on('data', (chunk) => {
            output += chunk;
          });
          child.on('error', reject);
          child.on('close', (code) =>
            code === 0 ? resolve(output) : reject(new Error('hook failed')),
          );
          child.stdin.end(
            JSON.stringify({ session_id: 's1', turn_id: 't1', tool_response: DENIED }),
          );
        }),
    ),
  );
  assert.equal(results.filter(Boolean).length, 1);
});

test('expires old markers on the next setup error', (t) => {
  const { dir, send } = session(t);
  send(DENIED);
  const folder = join(dir, 'chidock-run-notes');
  const old = readdirSync(folder)[0];
  utimesSync(join(folder, old), 1, 1);
  send(DENIED, { turn: 't2' });
  assert.ok(!readdirSync(folder).includes(old));
});

test('the configured command runs from a subdirectory and skips Git at the root', (t) => {
  const { dir } = session(t);
  const config = JSON.parse(readFileSync('.codex/hooks.json', 'utf8'));
  const command = config.hooks.PostToolUse[0].hooks[0].command;
  for (const cwd of ['.', 'mobile']) {
    const result = spawnSync('/bin/sh', ['-c', command], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: dir, GIT_DIR: cwd === '.' ? 'missing' : undefined },
      input: JSON.stringify({ session_id: 's1', turn_id: 't1', tool_response: DENIED }),
    });
    assert.equal(result.status, 0);
    assert.equal(result.stdout.includes('$run-notes'), cwd === 'mobile');
  }
});
