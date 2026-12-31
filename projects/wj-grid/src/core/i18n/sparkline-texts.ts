import { EN_NUMBER, IT_NUMBER } from './locale-formats';
import type { WjGridTexts } from './wj-grid-texts';

/* The text of the small charts in cells (#890), spread into the sets of wj-grid-texts.ts. */

type SparklineTexts = Pick<WjGridTexts, 'sparkline'>;

export const EN_SPARKLINE_TEXTS: SparklineTexts = {
  sparkline: ({ count, places, first, last, lowest, highest }) => {
    const some = count === places ? '' : `${EN_NUMBER.format(count)} of `;
    const words =
      count === 1 ? first : `first ${first}, last ${last}, lowest ${lowest}, highest ${highest}`;
    return `${some}${EN_NUMBER.format(places)} values: ${words}`;
  },
};

export const IT_SPARKLINE_TEXTS: SparklineTexts = {
  sparkline: ({ count, places, first, last, lowest, highest }) => {
    const all = count === places ? '' : ` su ${IT_NUMBER.format(places)}`;
    const words =
      count === 1
        ? `valore${all}: ${first}`
        : `valori${all}: primo ${first}, ultimo ${last}, minimo ${lowest}, massimo ${highest}`;
    return `${IT_NUMBER.format(count)} ${words}`;
  },
};
