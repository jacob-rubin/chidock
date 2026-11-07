import { parseTarget, runPostman } from './run.js';

process.exitCode = await runPostman(parseTarget(process.argv[2]), process.env);
