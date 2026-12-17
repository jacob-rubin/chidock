const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('node:path');

const config = getDefaultConfig(__dirname);

// Resolve @chidock/shared to TypeScript source through its @chidock/source export condition.
config.resolver.unstable_conditionNames = ['@chidock/source'];

// @chidock/shared uses NodeNext-style `.js` import suffixes. Metro does not fall back
// from an explicit `.js` to `.ts`, so rewrite those suffixes for imports whose source
// file lives inside the shared package.
const sharedMarkers = [
  `${path.sep}packages${path.sep}shared${path.sep}`,
  `${path.sep}@chidock${path.sep}shared${path.sep}`,
];
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const origin = context.originModulePath ?? '';
  if (
    sharedMarkers.some((marker) => origin.includes(marker)) &&
    (moduleName.startsWith('./') || moduleName.startsWith('../')) &&
    moduleName.endsWith('.js')
  ) {
    return context.resolveRequest(context, moduleName.slice(0, -3) + '.ts', platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
