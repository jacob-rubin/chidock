import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderOpenApi } from '../openapi.js';

const target = fileURLToPath(new URL('../../../../docs/api/openapi.json', import.meta.url));

await mkdir(path.dirname(target), { recursive: true });
await writeFile(target, await renderOpenApi());
process.stdout.write(`Wrote ${path.relative(process.cwd(), target)}\n`);
