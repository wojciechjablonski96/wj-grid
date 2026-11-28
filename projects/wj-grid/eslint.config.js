// @ts-check
const { defineConfig } = require('eslint/config');
const rootConfig = require('../../eslint.config.js');

/** Nothing below `grid/` may import the package through its own alias. */
const PACKAGE_ALIAS = {
  name: '@wojciechjablonski/grid',
  message: 'Import the file itself with a relative path; the alias is for consumers.',
};

module.exports = defineConfig([
  ...rootConfig,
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
