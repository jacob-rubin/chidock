import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

function mobileFolders(folders, message) {
  return { regex: String.raw`^(?:@/|(?:\.\./)+)(?:${folders})(?:/|$)`, message };
}

const noTests = mobileFolders('test', 'Application source cannot import tests.');
const noUI = [
  mobileFolders('screens|app|components|hooks', 'Keep UI and hooks out of the data layer.'),
  {
    group: ['expo-router', 'expo-router/**', '@react-navigation/**'],
    message: 'Keep navigation in the UI layer.',
  },
];

function mobileImports(...patterns) {
  return { 'no-restricted-imports': ['error', { patterns: [noTests, ...patterns] }] };
}

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'terraform/**',
      'docs/**',
      'mobile/ios/**',
      'mobile/.expo/**',
      'mobile/expo-env.d.ts',
      'mobile/src/services/api/schema.d.ts',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['mobile/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['mobile/src/**/*.{ts,tsx}'],
    rules: mobileImports(),
  },
  {
    files: ['mobile/src/{components,hooks}/**/*.{ts,tsx}'],
    rules: mobileImports(
      mobileFolders('screens|app', 'Components and hooks cannot import screens or routes.'),
    ),
  },
  {
    files: ['mobile/src/{stores,config,theme,types,constants}/**/*.{ts,tsx}'],
    rules: mobileImports(...noUI),
  },
  {
    files: ['mobile/src/{services,utils}/**/*.{ts,tsx}'],
    rules: mobileImports(
      ...noUI,
      mobileFolders('stores', 'Connect services to stores in a hook or provider.'),
      { regex: '^zustand(?:/vanilla|/react)?$', message: 'Define shared state in stores/.' },
    ),
  },
  {
    files: [
      'mobile/test/setup.ts',
      'mobile/test/matchers.ts',
      'mobile/test/compile-nativewind.cjs',
    ],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'readonly',
        process: 'readonly',
        console: 'readonly',
        __dirname: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: ['mobile/*.js', 'mobile/e2e/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        module: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  eslintConfigPrettier,
);
