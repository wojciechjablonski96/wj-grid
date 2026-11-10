/**
 * Every word the grid shows or announces, one key each. A key is a string, or a function when it
 * needs parameters; a plural is written inside the function with `Intl.PluralRules` on the set's
 * locale, falling back to the `other` form (Italian, for one, also has `many`).
 *
 * Each phase of the grid adds the keys it needs, with their texts in every set below.
 */
export interface WjGridTexts {
  /** A `boolean` column's `true`. */
  yes: string;
  /** A `boolean` column's `false`. */
  no: string;
}

/** A complete set of texts, with the locale that formats dates and numbers alongside them. */
export interface WjGridTextSet {
  /** A BCP 47 tag for `Intl`, e.g. `'it'`. */
  readonly locale: string;
  readonly texts: WjGridTexts;
}

/** English, the grid's default. */
export const WJ_GRID_EN: WjGridTextSet = {
  locale: 'en',
  texts: {
    yes: 'Yes',
    no: 'No',
  },
};

/** Italian, ready to use: `inject(WjGridIntl).use(WJ_GRID_IT)`. */
export const WJ_GRID_IT: WjGridTextSet = {
  locale: 'it',
  texts: {
    yes: 'Sì',
    no: 'No',
  },
};
