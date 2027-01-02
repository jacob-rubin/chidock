/** @type {import('@expo/fingerprint').Config} */
const config = {
  // Codemagic decodes the production Firebase plist, while GitHub Actions OTA publishes use the placeholder.
  ignorePaths: ['firebase/**/GoogleService-Info.plist'],
  fileHookTransform: (source, chunk, isEndOfFile) => {
    if (source.type === 'contents' && source.id === 'expoConfig' && isEndOfFile && chunk != null) {
      const parsed = JSON.parse(chunk.toString());
      if (parsed.ios && typeof parsed.ios === 'object') {
        delete parsed.ios.googleServicesFile;
      }
      return JSON.stringify(parsed);
    }
    return chunk;
  },
};

module.exports = config;
