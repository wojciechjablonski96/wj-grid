import type { WjGridTexts } from './wj-grid-texts';

/** The words and the locale that a function writes with: `WjGridIntl` is one. */
export interface WjGridTextSource {
  /** The texts in use. */
  readonly texts: () => WjGridTexts;
  /** The locale that writes numbers and days. */
  readonly locale: () => string;
}
