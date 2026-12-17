const { createRequire } = require('module');
const babel = createRequire(require.resolve('expo/package.json'))('@babel/core');
const src = `import { View } from 'react-native';
export function Pin(){ return <View className="bg-accent" testID="station-pin" />; }
`;
const out = babel.transformSync(src, {
  filename: __dirname + '/components/map/Pin.tsx',
  cwd: __dirname,
  configFile: __dirname + '/babel.config.js',
  caller: { name: 'metro', bundler: 'jest', platform: 'ios' },
});
console.log(out.code);
