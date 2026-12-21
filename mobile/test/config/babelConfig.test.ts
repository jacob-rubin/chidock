import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';

const mobileRoot = path.resolve(__dirname, '../..');

describe('mobile babel config', () => {
  test('compiles JSX for the release bundle', () => {
    const expoPackage = realpathSync(path.join(mobileRoot, 'node_modules/expo/package.json'));
    const script = [
      "const { createRequire } = require('node:module');",
      "const path = require('node:path');",
      'const mobileRoot = ' + JSON.stringify(mobileRoot) + ';',
      'const babel = createRequire(' + JSON.stringify(expoPackage) + ")('@babel/core');",
      "const result = babel.transformSync('export const Screen = () => <view />;', {",
      "  filename: path.join(mobileRoot, 'src/babel-smoke.tsx'),",
      "  configFile: path.join(mobileRoot, 'babel.config.js'),",
      '  babelrc: false,',
      '  cwd: mobileRoot,',
      '});',
      "if (!result?.code?.includes('jsx-runtime')) {",
      "  console.error(result?.code ?? 'no output');",
      '  process.exit(1);',
      '}',
      'console.log(result.code);',
    ].join('\n');
    const child = spawnSync(process.execPath, ['-e', script], {
      cwd: mobileRoot,
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? '',
        TMPDIR: process.env.TMPDIR ?? '',
        NODE_ENV: 'production',
      },
    });

    if (child.status !== 0) {
      throw new Error(child.stderr || child.stdout || 'babel transform failed');
    }
    expect(child.stdout).toContain('jsx-runtime');
  });
});
