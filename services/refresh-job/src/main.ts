import { realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { refreshOnce, type RefreshDeps } from './refresh.js';

export type MainDeps = RefreshDeps;

/** Returns the process exit code: 0 on success, 1 on any failure. */
export async function main(deps?: MainDeps): Promise<number> {
  return (await refreshOnce(deps)) ? 0 : 1;
}

/** True when `argv1` (the script Node was started with) is the module at `moduleUrl`. */
export function isEntryPoint(moduleUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(path.resolve(argv1)) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

if (isEntryPoint(import.meta.url, process.argv[1])) {
  process.exitCode = await main();
}
