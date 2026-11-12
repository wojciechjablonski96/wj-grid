/** One key of the sort as the announcement names it. */
export interface WjGridSortedKey {
  /** The column's header. */
  header: string;
  /** The direction, already `sortAscending` or `sortDescending`. */
  direction: string;
}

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
  /** Ascending, a lowercase fragment for `sortedBy` and `sortKey`. */
  sortAscending: string;
  /** Descending, a lowercase fragment for `sortedBy` and `sortKey`. */
  sortDescending: string;
  /** Announced after a sort from the header: every key, primary first. */
  sortedBy: (keys: readonly WjGridSortedKey[]) => string;
  /** Announced when a sort from the header removed the last key. */
  notSorted: string;
  /** The description of every sortable header: how to sort by keyboard. */
  sortHint: string;
  /** The description of a secondary sort key's header: its position (2 or more) and direction. */
  sortKey: (position: number, direction: string) => string;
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
    sortAscending: 'ascending',
    sortDescending: 'descending',
    sortedBy: (keys) =>
      `Sorted by ${keys.map((k) => `${k.header}, ${k.direction}`).join(', then by ')}`,
    notSorted: 'Not sorted',
    sortHint: 'Enter to sort, Shift+Enter to add a sort key',
    sortKey: (position, direction) => `sort key ${position}, ${direction}`,
  },
};

/** Italian, ready to use: `inject(WjGridIntl).use(WJ_GRID_IT)`. */
export const WJ_GRID_IT: WjGridTextSet = {
  locale: 'it',
  texts: {
    yes: 'Sì',
    no: 'No',
    sortAscending: 'crescente',
    sortDescending: 'decrescente',
    sortedBy: (keys) =>
      `Ordinamento per ${keys.map((k) => `${k.header}, ${k.direction}`).join(', poi per ')}`,
    notSorted: 'Nessun ordinamento',
    sortHint: 'Invio per ordinare, Maiusc+Invio per aggiungere una chiave',
    sortKey: (position, direction) => `chiave di ordinamento ${position}, ${direction}`,
  },
};
