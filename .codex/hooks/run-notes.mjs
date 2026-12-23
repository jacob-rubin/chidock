// After two setup errors in one turn, reminds the agent to use $run-notes.
// Codex doesn't pass exit codes to hooks, so this looks for common setup errors in the output.
// It saves only a count, because commands and output can contain places and searches.
import console from 'node:console';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SETUP_ERROR =
  /operation not permitted|permission denied|command not found|no such file or directory|no matches found:|could not resolve host|connection (?:became )?invalid/i;
const REMIND_AT = 2;
const REMINDER =
  'This turn has hit several setup errors. If getting past them took more than one try, ' +
  'use $run-notes before your final reply so the next run can skip the problem.';

function readEvent() {
  try {
    return JSON.parse(readFileSync(0, 'utf8')) ?? {};
  } catch {
    return {};
  }
}

const { session_id: session, turn_id: turn, tool_response: response } = readEvent();
if (session && turn && response && SETUP_ERROR.test(JSON.stringify(response))) {
  const dir = join(tmpdir(), 'chidock-run-notes');
  mkdirSync(dir, { recursive: true });
  const counter = join(
    dir,
    createHash('sha256')
      .update(session + '/' + turn)
      .digest('hex'),
  );
  appendFileSync(counter, 'x');
  if (statSync(counter).size === REMIND_AT) {
    const hookSpecificOutput = { hookEventName: 'PostToolUse', additionalContext: REMINDER };
    console.log(JSON.stringify({ hookSpecificOutput }));
  }
}
