module.exports = {
  preset: 'jest-expo',
  // Agent sandboxes block Watchman, and Jest works without it.
  watchman: false,
  testMatch: ['<rootDir>/test/**/*.test.ts?(x)'],
  setupFiles: ['<rootDir>/test/setup.ts'],
  setupFilesAfterEnv: ['<rootDir>/test/matchers.ts'],
  moduleNameMapper: {
    '^@/app.config$': '<rootDir>/app.config.ts',
    '^@/test/(.*)$': '<rootDir>/test/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@chidock/shared/mobile$': '<rootDir>/../packages/shared/src/mobile.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(?:.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg))',
  ],
};
