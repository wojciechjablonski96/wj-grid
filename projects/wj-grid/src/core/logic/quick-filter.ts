import type { RowTest } from './filter-rows';
import { isBlank } from './blank';

/** A column as the quick filter reads it. */
export interface SearchedColumn<T> {
  value(row: T): unknown;
  text(row: T): string;
}

/** Between the texts of two columns: white space, so no word holds it. */
const TEXT_SEPARATOR = '\n';

/** The words of a quick filter, folded; one with nothing left after folding is no word (#274, D1). */
export function wordsOf(quickFilter: string, fold: (text: string) => string): readonly string[] {
  return quickFilter
    .split(/\s+/u)
    .map((word) => fold(word))
    .filter((word) => word !== '');
}

/** What is searched in a row. */
export interface SearchText {
  /** The texts as they are shown. */
  readonly shown: string;
  readonly folded: string;
}

/**
 * The texts of each row in one, as `textOf` gives it, by the row itself (#274, D4). All are read
 * each time, as a `format` may read signals; a text that is the same as in `previous`, made with
 * the same `fold`, is not folded again (#282, D3).
 */
export function searchTexts<T>(
  rows: readonly T[],
  textOf: (row: T) => string,
  fold: (text: string) => string,
  previous?: ReadonlyMap<T, SearchText>,
): ReadonlyMap<T, SearchText> {
  return new Map(
    rows.map((row) => {
      const shown = textOf(row);
      const before = previous?.get(row);
      return [row, before?.shown === shown ? before : { shown, folded: fold(shown) }];
    }),
  );
}

/** The text of a row for the quick filter: those of its values that are not blank. */
export function shownText<T>(row: T, columns: readonly SearchedColumn<T>[]): string {
  return columns
    .filter((column) => !isBlank(column.value(row)))
    .map((column) => column.text(row))
    .join(TEXT_SEPARATOR);
}

/** A row passes when every word is in the text of one of its columns (#274, D2). */
export function quickTest<T>(
  words: readonly string[],
  texts: ReadonlyMap<T, SearchText>,
): RowTest<T> {
  return (row) => {
    const text = texts.get(row)?.folded ?? '';
    return words.every((word) => text.includes(word));
  };
}
