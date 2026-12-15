import { refresh } from './refresh.js';

process.exitCode = (await refresh()) ? 0 : 1;
