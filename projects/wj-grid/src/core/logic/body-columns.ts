/**
 * The cells and gaps of a windowed data row (#267, D5): the columns in the range or kept are
 * cells, each run of columns left out before a cell is one gap of their summed width.
 */

import type { VisibleRange } from './visible-range';

/** One child of a data row: a rendered cell, or a gap standing for columns not rendered. */
export type BodyColumn =
  | { readonly kind: 'cell'; readonly key: string; readonly position: number }
  | { readonly kind: 'gap'; readonly key: string; readonly width: number };

/**
 * The cells and gaps of a data row, in display order (D5). A position is a cell when it is in
 * `range` or its id is in `kept`. A run of other positions before a cell is a gap, keyed after
 * the cell that follows it; a trailing run, or one of width 0, gives no gap.
 *
 * @param ids Column id by position.
 * @param widths Width in rem by position.
 * @param range The scrolling positions to render.
 * @param kept Ids rendered wherever they are (D4); an id not shown is ignored.
 */
export function bodyColumns(
  ids: readonly string[],
  widths: readonly number[],
  range: VisibleRange,
  kept: ReadonlySet<string>,
): readonly BodyColumn[] {
  const columns: BodyColumn[] = [];
  let skipped = 0;
  ids.forEach((id, position) => {
    const isRendered = (position >= range.first && position < range.end) || kept.has(id);
    if (!isRendered) {
      skipped += widths[position];
      return;
    }
    if (skipped > 0) {
      columns.push({ kind: 'gap', key: `gap:${id}`, width: skipped });
    }
    columns.push({ kind: 'cell', key: `col:${id}`, position });
    skipped = 0;
  });
  return columns;
}

/** Whether two lists of body columns are equal entry by entry, so a row need not change. */
export function sameBodyColumns(a: readonly BodyColumn[], b: readonly BodyColumn[]): boolean {
  return a.length === b.length && a.every((column, index) => sameBodyColumn(column, b[index]));
}

function sameBodyColumn(a: BodyColumn, b: BodyColumn): boolean {
  if (a.kind === 'cell') {
    return b.kind === 'cell' && a.key === b.key && a.position === b.position;
  }
  return b.kind === 'gap' && a.key === b.key && a.width === b.width;
}
