// @ts-check
const { defineConfig } = require('eslint/config');
const sonarjs = require('eslint-plugin-sonarjs');
const rootConfig = require('../../eslint.config.js');

/** Nothing below `grid/` may import the package through its own alias. */
const PACKAGE_ALIAS = {
  name: '@wojciechjablonski/grid-angular',
  message: 'Import the file itself with a relative path; the alias is for consumers.',
};

/** A feature's imports: only core/ and its own folder. */
const FEATURE_LAYER = {
  regex: '^\.\./(?!\.\./core/)',
  message: 'A feature may import only from core/ and from its own folder.',
};

/**
 * The parts of resizing import down only (features/resizing/README.md): never the facade
 * `ColumnResizing`, nor a part beside them. Flat config replaces a rule's options instead of
 * merging them, so each block repeats the layer rules.
 */
function resizingPart(file, forbidden) {
  return {
    files: [`**/src/features/resizing/${file}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            PACKAGE_ALIAS,
            ...forbidden.map((name) => ({
              name,
              message: 'A resizing part may not import the facade or another part.',
            })),
          ],
          patterns: [FEATURE_LAYER],
        },
      ],
    },
  };
}

module.exports = defineConfig([
  ...rootConfig,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  // Readable methods (CODING_STANDARDS.md): SonarSource's defaults for TypeScript, specs and
  // their helpers included (#439).
  {
    files: ['**/src/**/*.ts'],
    plugins: { sonarjs },
    rules: {
      'sonarjs/cognitive-complexity': ['error', 15],
      'max-depth': ['error', 3],
      'max-params': ['error', 7],
      'max-lines-per-function': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      'sonarjs/no-identical-functions': 'error',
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
  // What a grid for another framework takes as it is (#797): nothing of Angular, not even a type,
  // directly or through another folder.
  {
    files: ['**/src/core/{logic,model,export,i18n,state-schema}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [PACKAGE_ALIAS],
          patterns: [
            {
              regex: '^@angular/',
              message:
                'core/{logic,model,export,i18n,state-schema} hold what does not depend on Angular.',
            },
            {
              regex: '^\\.\\./(?!(logic|model|export|i18n|state-schema)/)',
              message: 'core/{logic,model,export,i18n,state-schema} import only from each other.',
            },
          ],
        },
      ],
      // The rule above does not see an import in the middle of a file.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSImportType, ImportExpression',
          message: 'core/{logic,model,export,i18n,state-schema} import at the top of the file.',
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
          patterns: [FEATURE_LAYER],
        },
      ],
    },
  },
  resizingPart('handle-drag.ts', ['./column-resizing', './resize-mode']),
  resizingPart('resize-mode.ts', ['./column-resizing', './handle-drag', './press']),
  resizingPart('resize-widths.ts', [
    './column-resizing',
    './handle-drag',
    './resize-mode',
    './press',
  ]),
  // Readable templates (CODING_STANDARDS.md): the template binds values, the class computes them.
  // Not enabled: `cyclomatic-complexity` counts the whole template, so it measures how many
  // things a grid shows rather than how hard one binding is to read; `no-call-expression`
  // rejects reading a signal.
  {
    files: ['**/*.html'],
    rules: {
      '@angular-eslint/template/conditional-complexity': ['error', { maxComplexity: 3 }],
      '@angular-eslint/template/prefer-template-literal': 'error',
      '@angular-eslint/template/prefer-contextual-for-variables': 'error',
      '@angular-eslint/template/prefer-self-closing-tags': 'error',
      '@angular-eslint/template/attributes-order': 'error',
      '@angular-eslint/template/prefer-at-empty': 'error',
    },
  },
]);
