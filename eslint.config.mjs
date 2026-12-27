import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['apps/web', 'dist', 'node_modules', '.yarn', 'coverage', 'infrastructure'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Apps must not know which ORM is used: they import only from `@datastore`.
    files: ['apps/**/*.ts', 'libs/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'drizzle-orm',
                'drizzle-orm/*',
                'mysql2',
                'mysql2/*',
                'ioredis',
                '**/datastore/drizzle/**',
              ],
              message: 'Import from "@datastore" only. Apps must not depend on the ORM or driver.',
            },
          ],
        },
      ],
    },
  },
  { files: ['**/*.spec.ts'], languageOptions: { globals: globals.jest } },
  {
    // Integration tests check and clean up database rows directly.
    files: ['apps/**/*.integration.spec.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // utility is shared by every app and must not depend on any of them or on the data layer.
    files: ['utility/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@datastore', '**/apps/**', '**/datastore/**'],
              message: 'utility must not depend on apps or the datastore.',
            },
          ],
        },
      ],
    },
  },
  // CommonJS config files may use require().
  { files: ['*.config.js'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  // Command-line scripts print to the console on purpose.
  { files: ['scripts/**/*.mjs'], rules: { 'no-console': 'off' } },
  prettier,
);
