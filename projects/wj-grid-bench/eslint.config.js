// @ts-check
const { defineConfig } = require('eslint/config');
const gridConfig = require('../wj-grid/eslint.config.js');

// The bench app follows the grid's rules and uses the grid only as a consumer would.
module.exports = defineConfig([
  ...gridConfig,
  {
    files: ['**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'bench', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'bench', style: 'camelCase' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/wj-grid/src/**'],
              message: 'Import the grid through @wojciechjablonski/grid-angular, its public API',
            },
          ],
        },
      ],
    },
  },
]);
