const { getDefaultConfig } = require('expo/metro-config');
const { encodedMap, FlattenMap } = require('@jridgewell/trace-mapping');
const { withNativeWind } = require('nativewind/metro');
const path = require('node:path');
const { URL } = require('node:url');

const config = getDefaultConfig(__dirname);

// Expo SDK 58's iOS Source code explorer cannot decode Metro's indexed maps.
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metro, server) => {
  const middleware = enhanceMiddleware(metro, server);
  return (req, res, next) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (
      pathname.endsWith('.map') &&
      searchParams.get('platform') === 'ios' &&
      searchParams.get('dev') === 'true'
    ) {
      const end = res.end;
      res.end = function (body, ...args) {
        if (res.statusCode === 200 && typeof body === 'string' && body.startsWith('{')) {
          const map = JSON.parse(body);
          if (Array.isArray(map.sections)) {
            body = JSON.stringify(encodedMap(new FlattenMap(map)));
            res.removeHeader('Content-Length');
          }
        }
        return end.call(this, body, ...args);
      };
    }
    return middleware(req, res, next);
  };
};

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
