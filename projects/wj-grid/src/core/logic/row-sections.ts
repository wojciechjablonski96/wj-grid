/**
 * The sections of the rows below the header (#270): pinned top rows, data rows and pinned bottom
 * rows, in that visual order. Logical rows run through them: 0 is the header row, then the top
 * rows, the data rows and the bottom rows, each from 1 on.
 */

/** Where a row below the header belongs. */
export type RowSection = 'top' | 'data' | 'bottom';

/** The number of rows in each section below the header. */
export interface RowCounts {
  readonly top: number;
  readonly data: number;
  readonly bottom: number;
}

/** A logical row as its section and its 0-based index in that section. */
export type RowPlace =
  { readonly section: 'header' } | { readonly section: RowSection; readonly index: number };

/** The counts of a grid without rows. */
export const NO_ROWS: RowCounts = { top: 0, data: 0, bottom: 0 };

/** The last logical row: `top + data + bottom`. */
export function lastRow(counts: RowCounts): number {
  return counts.top + counts.data + counts.bottom;
}

/** The place of `row`, for `0 <= row <= lastRow(counts)`; row 0 is the header. */
export function placeOf(row: number, counts: RowCounts): RowPlace {
  if (row === 0) {
    return { section: 'header' };
  }
  const index = row - 1;
  if (index < counts.top) {
    return { section: 'top', index };
  }
  if (index < counts.top + counts.data) {
    return { section: 'data', index: index - counts.top };
  }
  return { section: 'bottom', index: index - counts.top - counts.data };
}

/** The logical row of `index` in `section`, for `0 <= index < counts[section]`. */
export function rowOf(section: RowSection, index: number, counts: RowCounts): number {
  switch (section) {
    case 'top':
      return index + 1;
    case 'data':
      return counts.top + index + 1;
    case 'bottom':
      return counts.top + counts.data + index + 1;
  }
}

/**
 * The data row that stands for `place` where only data rows count, such as the active row the
 * row anchor measures (#268, D8): a data row is itself, a bottom row stands for the last data
 * row, the header and a top row for none (−1).
 */
export function dataIndexOf(place: RowPlace, counts: RowCounts): number {
  switch (place.section) {
    case 'data':
      return place.index;
    case 'bottom':
      return counts.data - 1;
    default:
      return -1;
  }
}

/**
 * The logical row a Page key moves to from `row` (D6): Page keys move through the data rows
 * only. From the header or a top row Page Down goes a page into the data and Page Up stays; from
 * a bottom row Page Up goes a page above the end of the data and Page Down stays.
 *
 * `dataTarget` takes and returns data positions: 0 is above the first data row, data row `i` is
 * position `i + 1`; its Page Up never returns 0 from a data row.
 */
export function sectionPageTarget(
  row: number,
  direction: 1 | -1,
  counts: RowCounts,
  dataTarget: (dataPosition: number, direction: 1 | -1) => number,
): number {
  if (counts.data === 0) {
    return row;
  }
  const place = placeOf(row, counts);
  switch (place.section) {
    case 'header':
    case 'top':
      return direction === 1 ? counts.top + dataTarget(0, 1) : row;
    case 'data':
      return counts.top + dataTarget(place.index + 1, direction);
    case 'bottom':
      return direction === -1 ? counts.top + dataTarget(counts.data + 1, -1) : row;
  }
}
