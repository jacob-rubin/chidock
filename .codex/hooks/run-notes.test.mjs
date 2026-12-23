// Run with: node --test .codex/hooks/run-notes.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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
