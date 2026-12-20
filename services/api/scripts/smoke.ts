import { mintAppCheckToken } from './smoke/appCheck.js';
import { runSmokeFromEnv } from './smoke/checks.js';

process.exitCode = await runSmokeFromEnv(process.env, {
  mintAppCheckToken: (config) => mintAppCheckToken(config),
  write: (line) => process.stdout.write(`${line}\n`),
});
