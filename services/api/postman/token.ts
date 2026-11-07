import { copyToken } from './run.js';

process.exitCode = await copyToken(process.env);
