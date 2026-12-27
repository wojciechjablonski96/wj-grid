// @ts-check
/** @type {import('stylelint').Config} */
module.exports = {
  extends: ['stylelint-config-standard-scss'],
  rules: {
    // kebab-case.
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*$',
      { message: 'Expected class selector "%s" to be kebab-case' },
    ],
    // rem for spacing and sizes, em in media queries; px only where a hairline must stay a hairline.
    'unit-disallowed-list': [
      ['px'],
      {
        ignoreProperties: { px: ['/^border/', '/^outline/', 'box-shadow'] },
      },
    ],
  },
  overrides: [
    {
      // wj-grid (CODING_STANDARDS.md, Styles): the structure rules of stylelint-config-sass-guidelines.
      files: ['projects/wj-grid/**/*.scss'],
      rules: {
        'max-nesting-depth': [1, { ignoreAtRules: ['each', 'media', 'supports', 'include'] }],
        'selector-max-compound-selectors': 3,
        'selector-max-id': 0,
        'selector-no-qualifying-type': true,
        // A token's fallback is written once, in core/styles/_tokens.scss.
        'declaration-property-value-disallowed-list': [
          { '/.*/': ['/var\\(--wj-grid-[a-z-]+,/'] },
          { message: 'Use the token variable from core/styles/tokens, which holds the fallback' },
        ],
      },
    },
    {
      files: ['projects/wj-grid/src/core/styles/_tokens.scss'],
      rules: { 'declaration-property-value-disallowed-list': null },
    },
  ],
};
