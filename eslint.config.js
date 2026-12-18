import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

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
    files: ['mobile/src/components/**/*.{ts,tsx}', 'mobile/src/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/screens',
                '@/screens/**',
                '@/app',
                '@/app/**',
                '../screens',
                '../screens/**',
                '../../screens',
                '../../screens/**',
                '../../../screens',
                '../../../screens/**',
                '../app',
                '../app/**',
                '../../app',
                '../../app/**',
                '../../../app',
                '../../../app/**',
              ],
              message:
                'Components and hooks cannot import screens or routes. Move shared behavior into a hook, store, service, or utility.',
            },
            {
              group: [
                '@/test',
                '@/test/**',
                '../test',
                '../test/**',
                '../../test',
                '../../test/**',
                '../../../test',
                '../../../test/**',
              ],
              message: 'Application source cannot import tests.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'mobile/src/stores/**/*.{ts,tsx}',
      'mobile/src/services/**/*.{ts,tsx}',
      'mobile/src/utils/**/*.{ts,tsx}',
      'mobile/src/config/**/*.{ts,tsx}',
      'mobile/src/theme/**/*.{ts,tsx}',
      'mobile/src/types/**/*.{ts,tsx}',
      'mobile/src/constants/**/*.{ts,tsx}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/screens',
                '@/screens/**',
                '@/app',
                '@/app/**',
                '@/components',
                '@/components/**',
                '../screens',
                '../screens/**',
                '../../screens',
                '../../screens/**',
                '../../../screens',
                '../../../screens/**',
                '../app',
                '../app/**',
                '../../app',
                '../../app/**',
                '../../../app',
                '../../../app/**',
                '../components',
                '../components/**',
                '../../components',
                '../../components/**',
                '../../../components',
                '../../../components/**',
                'expo-router',
              ],
              message:
                'Stores, services, and utilities cannot import UI or navigation. Keep that work in screens, components, or hooks.',
            },
            {
              group: [
                '@/test',
                '@/test/**',
                '../test',
                '../test/**',
                '../../test',
                '../../test/**',
                '../../../test',
                '../../../test/**',
              ],
              message: 'Application source cannot import tests.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['mobile/src/app/**/*.{ts,tsx}', 'mobile/src/screens/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/test',
                '@/test/**',
                '../test',
                '../test/**',
                '../../test',
                '../../test/**',
                '../../../test',
                '../../../test/**',
              ],
              message: 'Application source cannot import tests.',
            },
          ],
        },
      ],
    },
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
    files: ['mobile/*.js'],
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
