import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('worktrees start without copies of ignored local files', () => {
  const file = '.worktreeinclude';
  const rules = existsSync(file) ? readFileSync(file, 'utf8') : '';
  assert.doesNotMatch(rules, /^[ \t]*[^#\s]/m, 'Automatic worktree copies are disabled');
});
