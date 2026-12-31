import type { WjGridSparklineSummary } from '../model/wj-grid-sparkline';
import type { WjGridTexts } from './wj-grid-texts';

/* The text of the small charts in cells (#890), spread into the sets of wj-grid-texts.ts. */

type SparklineTexts = Pick<WjGridTexts, 'sparkline'>;

const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

export const EN_SPARKLINE_TEXTS: SparklineTexts = {
  sparkline: (series) => `${enCount(series)}: ${enNumbers(series)}`,
};

export const IT_SPARKLINE_TEXTS: SparklineTexts = {
  sparkline: (series) => `${itCount(series)}: ${itNumbers(series)}`,
};

function enCount({ count, places }: WjGridSparklineSummary): string {
  const all = `${EN_NUMBER.format(places)} values`;
  return count === places ? all : `${EN_NUMBER.format(count)} of ${all}`;
}

function enNumbers({ count, first, last, lowest, highest }: WjGridSparklineSummary): string {
  return count === 1 ? first : `first ${first}, last ${last}, lowest ${lowest}, highest ${highest}`;
}

function itCount({ count, places }: WjGridSparklineSummary): string {
  const some = `${IT_NUMBER.format(count)} ${count === 1 ? 'valore' : 'valori'}`;
  return count === places ? some : `${some} su ${IT_NUMBER.format(places)}`;
}

function itNumbers({ count, first, last, lowest, highest }: WjGridSparklineSummary): string {
  return count === 1
    ? first
    : `primo ${first}, ultimo ${last}, minimo ${lowest}, massimo ${highest}`;
}
