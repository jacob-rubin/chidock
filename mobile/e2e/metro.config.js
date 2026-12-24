// run.sh builds the test app with this config. It is the app's normal Metro config, except that
// stubs.ts replaces the API client and App Check. The tests then need no backend.
const path = require('node:path');
const config = require('../metro.config.js');

const stubs = path.join(__dirname, 'stubs.ts');
const stubbedFiles = [
  path.join(__dirname, '../src/services/api/client.ts'),
  path.join(__dirname, '../src/services/app-check/appCheck.ts'),
];

// Metro calls resolveRequest for every import to find the file it points to.
const findFile = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const file = findFile(context, moduleName, platform);
  if (stubbedFiles.includes(file.filePath)) {
    return { ...file, filePath: stubs };
  }
  return file;
};

module.exports = config;
