import { refreshOnce } from './refresh.js';

process.exitCode = (await refreshOnce()) ? 0 : 1;
