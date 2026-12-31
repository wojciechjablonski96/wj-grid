import type { WjGridTexts } from '../i18n/wj-grid-texts';
import { isSeriesNumber, spanOf } from './series-numbers';

/** The words and the locale of a series: `WjGridIntl` is one. */
export interface WjGridSparklineIntl {
  /** The texts in use. */
  readonly texts: () => WjGridTexts;
  /** The locale that writes the numbers. */
  readonly locale: () => string;
}

/** Options of {@link wjGridSparklineText}. */
export interface WjGridSparklineTextOptions {
  /** The text of one number, with its unit for example. By default as the locale writes it. */
  readonly format?: (value: number) => string;
}

/**
 * A function that says a series of numbers in words, "12 values: first 3, last 18, lowest 2,
 * highest 20", as a `wj-grid-sparkline` does. It is made for the `format` of the column, so that
 * copies, files and search have the words too (#890):
 *
 * ```ts
 * private readonly salesText = wjGridSparklineText(inject(WjGridIntl));
 * // { id: 'sales', header: 'Sales', field: 'sales', cell: this.trend(), format: this.salesText }
 * ```
 *
 * The text is empty for a series without a number, and for what is no list.
 */
export function wjGridSparklineText(
  intl: WjGridSparklineIntl,
  options: WjGridSparklineTextOptions = {},
): (values: unknown) => string {
  return (values) => {
    const series: readonly unknown[] = Array.isArray(values) ? values : [];
    const numbers = series.filter(isSeriesNumber);
    const span = spanOf(numbers);
    if (!span) {
      return '';
    }
    const format = options.format ?? numberFormatOf(intl.locale());
    if (series.length === 1) {
      return format(numbers[0]);
    }
    return intl.texts().sparkline({
      count: numbers.length,
      places: series.length,
      first: format(numbers[0]),
      last: format(numbers[numbers.length - 1]),
      lowest: format(span.low),
      highest: format(span.high),
    });
  };
}

/** Three decimals, as by default, or three digits for a small number, which would be 0. */
const NUMBER_DIGITS = {
  maximumFractionDigits: 3,
  maximumSignificantDigits: 3,
  roundingPriority: 'morePrecision',
} as const;

let lastFormat: { readonly locale: string; readonly write: (value: number) => string } | null =
  null;

/** The format of the last locale is kept: it is slow to make, and each cell needs it. */
function numberFormatOf(locale: string): (value: number) => string {
  if (lastFormat?.locale !== locale) {
    const numbers = new Intl.NumberFormat(locale, NUMBER_DIGITS);
    lastFormat = { locale, write: (value) => numbers.format(value) };
  }
  return lastFormat.write;
}
