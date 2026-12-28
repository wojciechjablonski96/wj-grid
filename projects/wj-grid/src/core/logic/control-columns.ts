import type { WjGridColumnBase } from '../model/wj-grid-column-base';

/** The width of a column of checkboxes or handles, in rem: a target of 48 px. */
const CONTROL_WIDTH = 3;

/** What the user may do with whole rows. */
export interface RowControls {
  readonly canSelect: boolean;
  readonly canMove: boolean;
}

/** What a column of controls keeps of its options: they mean the same for every row and framework. */
type ControlColumn = Pick<
  WjGridColumnBase<never>,
  | 'id'
  | 'header'
  | 'rowSelector'
  | 'rowHandle'
  | 'width'
  | 'pinned'
  | 'hideable'
  | 'visible'
  | 'hideBelow'
  | 'columnGroup'
  | 'showWhen'
>;

/** Whether a column has a control for each row, and no data. */
export function isControlColumn<T>(column: WjGridColumnBase<T>): boolean {
  return column.rowSelector === true || column.rowHandle === true;
}

/**
 * The columns as the grid reads them (#275, D6; #289, D4). A `rowSelector` or `rowHandle` column
 * keeps only what makes sense for its control, so a default the app gives every column (`sortable`,
 * `resizable`) does not reach it; it is left out while rows cannot be selected, or moved. The same
 * list when there is none.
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

/** A column with both is one of checkboxes. */
function isUseful<T>(column: WjGridColumnBase<T>, { canSelect, canMove }: RowControls): boolean {
  return column.rowSelector ? canSelect : canMove;
}

function controlColumn(column: ControlColumn): ControlColumn {
  const { id, header, pinned, hideable, visible, hideBelow, columnGroup, showWhen } = column;
  return {
    id,
    header,
    ...(column.rowSelector ? { rowSelector: true } : { rowHandle: true }),
    width: column.width ?? CONTROL_WIDTH,
    pinned,
    hideable,
    visible,
    hideBelow,
    columnGroup,
    showWhen,
  };
}
