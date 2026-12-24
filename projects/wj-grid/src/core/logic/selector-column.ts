import type { WjGridColumn } from '../model/wj-grid-column';

/** The width of a column of checkboxes, in rem: a target of 48 px. */
const SELECTOR_WIDTH = 3;

/**
 * The columns as the grid reads them (#275, D6). A `rowSelector` column keeps only what makes sense
 * for checkboxes, so a default the app gives every column (`sortable`, `resizable`) does not reach
 * it; it is left out while rows cannot be selected. The same list when there is none.
 */
export function withSelectorColumns<T>(
  columns: readonly WjGridColumn<T>[],
  canSelect: boolean,
): readonly WjGridColumn<T>[] {
  if (!columns.some((column) => column.rowSelector)) {
    return columns;
  }
  return columns
    .filter((column) => canSelect || !column.rowSelector)
    .map((column) => (column.rowSelector ? selectorColumn(column) : column));
}

function selectorColumn<T>(column: WjGridColumn<T>): WjGridColumn<T> {
  const { id, header, pinned, hideable, visible, hideBelow, columnGroup, showWhen } = column;
  return {
    id,
    header,
    rowSelector: true,
    width: column.width ?? SELECTOR_WIDTH,
    pinned,
    hideable,
    visible,
    hideBelow,
    columnGroup,
    showWhen,
  };
}
