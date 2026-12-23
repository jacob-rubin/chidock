import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '*.md'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean)
  .sort();
const plan = /^docs\/exec-plans\/(?:frontend\/)?((?:EP|FE)-\d+)-.+\.md$/;
const indexes = new Map([
  ['docs/exec-plans/README.md', 'EP'],
  ['docs/exec-plans/frontend/README.md', 'FE'],
]);

function report(file, line, error) {
  process.stderr.write(`${file}:${line} ${error}\n`);
  process.exitCode = 1;
}

function checkLinks(file) {
  let fence;
  const seen = new Set();
  const prefix = indexes.get(file);
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  for (const [i, line] of lines.entries()) {
    const marker = line.trimStart().match(/^`{3,}|^~{3,}/)?.[0];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined;
      continue;
    }
    if (marker) {
      fence = marker;
      continue;
    }
    if (/^(?: {4}|\t)/.test(line)) continue;
    const prose = line.replace(/(`+).*?\1/g, '');
    for (const [, label, target] of prose.matchAll(/\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
      const path = target.split(/[?#]/, 1)[0];
      if (!path || /^(?:[a-z]+:|\/)/i.test(path)) continue;
      const dest = join(dirname(file), path);
      if (!existsSync(dest)) report(file, i + 1, `missing file ${path}`);
      if (prefix && /^\|\s*\[/.test(line) && /^(EP|FE)-\d+$/.test(label)) {
        if (seen.has(label)) report(file, i + 1, `duplicate ID ${label}`);
        if (
          !label.startsWith(prefix) ||
          dest.match(plan)?.[1] !== label ||
          dirname(dest) !== dirname(file)
        )
          report(file, i + 1, `wrong plan for ${label}`);
        else if (/\|\s*(active|planned)\s*\|/.test(line) && existsSync(dest)) checkLinks(dest);
        seen.add(label);
      }
    }
  }
  if (prefix) {
    const ids = new Set();
    for (const path of files) {
      const id = path.match(plan)?.[1];
      if (!id || dirname(path) !== dirname(file)) continue;
      if (ids.has(id)) report(path, 1, `duplicate file for ${id}`);
      ids.add(id);
      if (!seen.has(id)) report(file, 1, `missing entry for ${id}`);
    }
  }
}

for (const file of files) {
  if (!plan.test(file)) checkLinks(file);
}
