import assert from 'node:assert/strict';
import {
  existsSync,
  readFileSync,
  realpathSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import process from 'node:process';

import test from 'node:test';

test('Claude Code loads the same skills and area guides as other agents', () => {
  assert.equal(realpathSync('.claude/skills'), realpathSync('.agents/skills'));
  for (const guide of ['AGENTS.md', 'mobile/AGENTS.md', 'terraform/AGENTS.md']) {
    const entry = join(dirname(guide), 'CLAUDE.md');
    assert.equal(readFileSync(entry, 'utf8').trim(), '@AGENTS.md', entry);
  }
});

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'chidock-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('sync regenerates the contract before mobile types and stops on errors', (t) => {
  assert.ok(scripts['api:sync'], 'missing api:sync');
  const dir = scratch(t);
  writeFileSync(
    join(dir, 'pnpm'),
    '#!/bin/sh\necho "$*"\nif [ "$1" = "$FAIL" ]; then exit 9; fi\n',
    { mode: 0o755 },
  );
  function run(FAIL) {
    return spawnSync('/bin/sh', ['-c', scripts['api:sync']], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: dir, FAIL },
    });
  }
  const success = run('');
  assert.equal(success.status, 0);
  assert.equal(success.stdout, 'openapi\n--filter @chidock/mobile run api:types\n');
  assert.equal(run('openapi').stdout, 'openapi\n');
  assert.equal(run('openapi').status, 9);
  assert.equal(run('--filter').status, 9);
});

test('docs and workflow tests run in PR checks', () => {
  const checks = readFileSync('scripts/ci/check.sh', 'utf8');
  assert.match(checks, /^node --test \.codex\/hooks\/run-notes\.test\.mjs$/m);
  assert.match(checks, /^node --test scripts\/ci\/sim\.test\.mjs$/m);
  assert.match(checks, /^pnpm docs:check$/m);
  assert.match(checks, /^node --test scripts\/ci\/workflow\.test\.mjs$/m);
  assert.equal(scripts['docs:check'], 'node scripts/ci/check-docs.mjs');
});

test('docs checks active local links and plan IDs without reading archived plans', (t) => {
  const root = scratch(t);
  execFileSync('git', ['init', '-q'], { cwd: root });
  function write(path, text) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  const index = 'docs/exec-plans/README.md';
  const row = '| [EP-01](EP-01-demo.md) | Demo | merged (#1) | — |';
  write(index, row);
  write('docs/exec-plans/EP-01-demo.md', '[old](gone.md)');
  write('.agents/skills/check/SKILL.md', '[ok](../../../mobile/AGENTS.md#usage)');
  write(
    'mobile/AGENTS.md',
    [
      '[here](#local) [offsite](https://example.org) [email](mailto:a@example.org)',
      '`[inline](gone.md)`',
      '~~~md',
      '[example](gone.md)',
      '~~~',
      '```',
      '[example](gone.md)',
      '```',
    ].join('\n'),
  );
  function check() {
    return spawnSync(process.execPath, [resolve('scripts/ci/check-docs.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
  }
  const valid = check();
  assert.equal(valid.status, 0, valid.stderr);
  write(index, row.replace('merged (#1)', 'active'));
  assert.match(check().stderr, /EP-01-demo.md:1.*gone.md/);
  write('mobile/AGENTS.md', 'Header\n[broken](missing.md)');
  write(index, row + '\n' + row + '\n| [EP-02](EP-01-demo.md) |');
  const invalid = check();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /mobile\/AGENTS.md:2.*missing.md/);
  assert.match(invalid.stderr, /README.md:2.*duplicate.*EP-01/i);
  assert.match(invalid.stderr, /README.md:3.*EP-02/);
  write('mobile/AGENTS.md', 'OK');
  write(index, row);
  write('docs/exec-plans/EP-01-other.md', 'Duplicate');
  assert.match(check().stderr, /EP-01-other.md:1.*duplicate/i);
  write(index, '');
  assert.match(check().stderr, /missing.*EP-01/i);
});

test('Claude Code runs the shared reminder only on Bash failures', (t) => {
  const dir = scratch(t);
  const file = '.claude/settings.json';
  assert.ok(existsSync(file), 'Missing Claude project settings');
  const { hooks } = JSON.parse(readFileSync(file, 'utf8'));
  assert.ok(!JSON.stringify(hooks.PostToolUse ?? []).includes('run-notes'));
  const [group] = hooks.PostToolUseFailure;
  assert.equal(group.matcher, '^Bash$');
  const [hook] = group.hooks;
  assert.equal(hook.type, 'command');
  const failure = {
    session_id: 'claude-session',
    prompt_id: 'first',
    hook_event_name: 'PostToolUseFailure',
    tool_name: 'Bash',
    error: 'Exit code 1\n  Error: listen EPERM',
  };
  function send(fields = {}) {
    const result = spawnSync('/bin/sh', ['-c', hook.command], {
      cwd: resolve('mobile'),
      env: { PATH: process.env.PATH, TMPDIR: dir, CLAUDE_PROJECT_DIR: process.cwd() },
      input: JSON.stringify({ ...failure, ...fields }),
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  assert.equal(send({ error: 'Exit code 1\nTests: 1 failed' }), '');
  assert.equal(send({ is_interrupt: true }), '');
  const reminder = send();
  assert.match(reminder, /\/run-notes/);
  assert.equal(JSON.parse(reminder).hookSpecificOutput.hookEventName, 'PostToolUseFailure');
  assert.equal(send({ tool_use_id: 'second-call' }), '');
  assert.equal(send({ prompt_id: 'next' }), reminder);
});
