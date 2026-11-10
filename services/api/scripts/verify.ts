import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { JobsClient } from '@google-cloud/run';

import { runCloudDeployVerification, type E2eResult } from './cloudDeployVerify.js';
import { mintAppCheckToken } from './smoke/appCheck.js';
import { runSmokeFromEnv } from './smoke/checks.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const VITEST = 'e2e/node_modules/vitest/vitest.mjs';
const E2E_CONFIG = 'e2e/vitest.deployed.config.ts';

function write(line: string): void {
  process.stdout.write(`${line}\n`);
}

async function runRefreshJob(name: string): Promise<void> {
  const client = new JobsClient();
  try {
    const [operation] = await client.runJob({ name });
    const [execution] = await operation.promise();
    const succeeded = execution.succeededCount ?? 0;
    if (succeeded < (execution.taskCount ?? 1)) throw new Error('RefreshExecutionFailed');
  } finally {
    await client.close();
  }
}

/** Output is captured, never inherited, so only lines the adapter approves reach the log. */
function runE2e(env: Record<string, string>): Promise<E2eResult> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [VITEST, 'run', '--config', E2E_CONFIG], {
      cwd: REPO_ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', () => resolve({ exitCode: 1, lines: [] }));
    child.on('close', (code) => resolve({ exitCode: code ?? 1, lines: output.split(/\r?\n/) }));
  });
}

process.exitCode = await runCloudDeployVerification(process.env, {
  runRefreshJob,
  runSmoke: (env) =>
    runSmokeFromEnv(env, {
      fetch,
      mintAppCheckToken: (config) => mintAppCheckToken(config),
      write,
    }),
  runE2e,
  write,
});
