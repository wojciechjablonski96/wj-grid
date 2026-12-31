import type { WjGridColumnBase } from '../model/wj-grid-column-base';

/** The width of a column of checkboxes or handles, in rem: a target of 48 px. */
const CONTROL_WIDTH = 3;

/** What the user may do with whole rows. */
export interface RowControls {
  readonly canSelect: boolean;
  readonly canMove: boolean;
}

/** What a control column keeps of its options: they mean the same for every row and framework. */
type ControlColumn = Pick<
  WjGridColumnBase<never>,
  | 'id'
  | 'header'
  | 'rowSelector'
  | 'rowHandle'
  | 'rowNumber'
  | 'width'
  | 'pinned'
  | 'hideable'
  | 'visible'
  | 'hideBelow'
  | 'columnGroup'
  | 'showWhen'
>;

/** What makes a column one of controls. */
export type ControlFlags = Pick<WjGridColumnBase<never>, 'rowSelector' | 'rowHandle' | 'rowNumber'>;

/** Whether a column has no data: a control or the number of each row. */
export function isControlColumn(column: ControlFlags): boolean {
  return column.rowSelector === true || column.rowHandle === true || column.rowNumber === true;
}

/** Whether a column has something in its cells to calculate with. */
export function hasData<T>(column: WjGridColumnBase<T>): boolean {
  return !isControlColumn(column) && (column.value ?? column.field) !== undefined;
}

/**
 * The columns as the grid reads them (#275, D6; #289, D4; #883, D1). A control column keeps only
 * what makes sense without data, so a default the app gives every column (`sortable`, `resizable`)
 * does not reach it. One of checkboxes or handles is left out while rows cannot be selected, or
 * moved. The same list when there is none.
 */
export function withControlColumns<Column extends WjGridColumnBase<never>>(
  columns: readonly Column[],
  controls: RowControls,
): readonly (Column | ControlColumn)[] {
  if (!columns.some(isControlColumn)) {
    return columns;
  }
  return columns
    .filter((column) => !isControlColumn(column) || isUseful(column, controls))
    .map((column) => (isControlColumn(column) ? controlColumn(column) : column));
}

/** Of several flags the first counts: `rowSelector`, `rowHandle`, `rowNumber`. */
function isUseful<T>(column: WjGridColumnBase<T>, { canSelect, canMove }: RowControls): boolean {
  if (column.rowSelector) {
    return canSelect;
  }
  return column.rowHandle ? canMove : true;
}

function controlColumn(column: ControlColumn): ControlColumn {
  const { id, header, pinned, hideable, visible, hideBelow, columnGroup, showWhen } = column;
  return {
    id,
    header,
    ...controlOf(column),
    pinned,
    hideable,
    visible,
    hideBelow,
    columnGroup,
    showWhen,
  };
}

/** Its flag and its width; that of a column of numbers follows from them, unless the app says it. */
function controlOf({ rowSelector, rowHandle, width }: ControlColumn): Partial<ControlColumn> {
  if (rowSelector) {
    return { rowSelector, width: width ?? CONTROL_WIDTH };
  }
  return rowHandle ? { rowHandle, width: width ?? CONTROL_WIDTH } : { rowNumber: true, width };
}
