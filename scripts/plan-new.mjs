import console from 'node:console';
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs';
import process from 'node:process';

const args = process.argv.slice(2);
const frontend = args[0] === '--frontend';
if (frontend) args.shift();
const title = args.join(' ').trim();
const slug = title
  .normalize('NFKD')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');
if (!slug || title.startsWith('-') || /[\r\n|<>[\]]/.test(title) || slug.length > 150) {
  console.error('Usage: pnpm plan:new [--frontend] "Short plan title"');
  process.exit(2);
}
const root = 'docs/exec-plans';
const dir = frontend ? root + '/frontend' : root;
const prefix = frontend ? 'FE' : 'EP';
const index = dir + '/README.md';
const text = readFileSync(index, 'utf8');
const numbers = [...text.matchAll(/^\| \[(?:EP|FE)-(\d+)\]/gm)].map((match) => Number(match[1]));
for (const name of readdirSync(dir)) {
  const match = /^(?:EP|FE)-(\d+)-.*\.md$/.exec(name);
  if (match) numbers.push(Number(match[1]));
}
const id = prefix + '-' + String(Math.max(-1, ...numbers) + 1).padStart(2, '0');
const file = id + '-' + slug + '.md';
const branch = 'codex/' + id.toLowerCase() + '-' + slug;
const template = readFileSync(root + '/TEMPLATE.md', 'utf8');
const body = template.replace(
  /^# EP-NN .+/,
  () => '# ' + id + ' — ' + title + '\n\nBranch `' + branch + '`',
);
const row = '| [' + id + '](' + file + ') | ' + title + ' | planned | — |';
const path = dir + '/' + file;
writeFileSync(path, body, { flag: 'wx' });
try {
  writeFileSync(index, text.trimEnd() + '\n' + row + '\n');
} catch (error) {
  unlinkSync(path);
  throw error;
}
console.log('Created ' + path + ' and updated ' + index + '. Suggested branch: ' + branch);
