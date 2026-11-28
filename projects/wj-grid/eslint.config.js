// @ts-check
const { defineConfig } = require('eslint/config');
const sonarjs = require('eslint-plugin-sonarjs');
const rootConfig = require('../../eslint.config.js');

/** Nothing below `grid/` may import the package through its own alias. */
const PACKAGE_ALIAS = {
  name: '@wojciechjablonski/grid',
  message: 'Import the file itself with a relative path; the alias is for consumers.',
};

module.exports = defineConfig([
  ...rootConfig,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  // Readable methods (CODING_STANDARDS.md): SonarSource's defaults for TypeScript.
  {
    files: ['**/src/**/*.ts'],
    ignores: ['**/*.spec.ts', '**/src/grid/testing/**'],
    plugins: { sonarjs },
    rules: {
      'sonarjs/cognitive-complexity': ['error', 15],
      'max-depth': ['error', 3],
      'max-params': ['error', 7],
      'max-lines-per-function': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['**/*.ts'],
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'wj',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'wj',
          style: 'kebab-case',
        },
      ],
    },
  },
  // Layers (src/README.md, ADR-0007): core/ imports nothing above it; a feature imports only
  // core/ and its own folder; grid/ has no restriction.
  {
    files: ['**/src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [PACKAGE_ALIAS],
          patterns: [
            {
              regex: '^(\.\./){2,}',
              message: 'core/ may not import from features/ or grid/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/src/features/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [PACKAGE_ALIAS],
          patterns: [
            {
              regex: '^\.\./(?!\.\./core/)',
              message: 'A feature may import only from core/ and from its own folder.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    rules: {},
  },
]);
