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

/**
 * The folded texts of each row in one, by the row itself (#274, D4). For every row at once: a
 * `format` may read signals, which a text stored on demand would not follow.
 */
export function searchTexts<T>(
  rows: readonly T[],
  columns: readonly SearchedColumn<T>[],
  fold: (text: string) => string,
): ReadonlyMap<T, string> {
  return new Map(rows.map((row) => [row, searchText(row, columns, fold)]));
}

function searchText<T>(
  row: T,
  columns: readonly SearchedColumn<T>[],
  fold: (text: string) => string,
): string {
  return columns
    .filter((column) => !isBlank(column.value(row)))
    .map((column) => fold(column.text(row)))
    .join(TEXT_SEPARATOR);
}

/** A row passes when every word is in the text of one of its columns (#274, D2). */
export function quickTest<T>(words: readonly string[], texts: ReadonlyMap<T, string>): RowTest<T> {
  return (row) => {
    const text = texts.get(row) ?? '';
    return words.every((word) => text.includes(word));
  };
}
