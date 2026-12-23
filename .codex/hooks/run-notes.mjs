import console from 'node:console';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = join(tmpdir(), 'chidock-run-notes');
const week = 7 * 24 * 60 * 60 * 1000;
const diagnostic =
  /^(?:[\w./-]+:(?:\d+:)? (?:.*: )?(?:operation not permitted|permission denied|command not found|no such file or directory|no matches found)|curl: \(6\) Could not resolve host|(?:\d[^\n]* )?CoreSimulatorService connection became invalid|(?:Error: )?(?:listen|connect) EPERM)\b/im;

function claim(path) {
  try {
    writeFileSync(path, '', { flag: 'wx', mode: 0o600 });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

function expireMarkers() {
  const cutoff = Date.now() - week;
  for (const name of readdirSync(dir)) {
    if (!/^[a-f0-9]{64}(?:\.sent)?$/.test(name)) continue;
    const path = join(dir, name);
    if (statSync(path, { throwIfNoEntry: false })?.mtimeMs < cutoff) unlinkSync(path);
  }
}

function remind(event) {
  const claude = event.hook_event_name === 'PostToolUseFailure';
  if (claude && (event.is_interrupt || event.tool_name !== 'Bash')) return;
  const session = event.session_id;
  const turn = claude ? event.prompt_id : event.turn_id;
  const response = claude ? event.error : event.tool_response;
  if (!session || !turn || !response) return;
  const code = response.exit_code ?? response.exitCode;
  const output =
    typeof response === 'string' ? response : [response.output, response.stderr].join('\n');
  if (code === 0 || !diagnostic.test(output.replace(/^[ \t]+/gm, ''))) return;

  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const marker = join(
    dir,
    createHash('sha256')
      .update(session + '/' + turn)
      .digest('hex'),
  );
  // Without an explicit failure status, wait for a second diagnostic.
  if (claim(marker)) {
    expireMarkers();
    if (!claude && !Number.isInteger(code)) return;
  }
  if (claim(marker + '.sent')) {
    const hookEventName = claude ? 'PostToolUseFailure' : 'PostToolUse';
    const skill = claude ? '/run-notes' : '$run-notes';
    const additionalContext = `Possible setup failure. If the fix is reusable, use ${skill} before finishing.`;
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
  }
}

try {
  remind(JSON.parse(readFileSync(0, 'utf8')));
} catch {
  // A reminder must never interrupt the task or print tool input.
}
