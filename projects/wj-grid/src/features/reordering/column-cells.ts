import type { ColumnDragPort } from '../../core/contracts/column-drag-port';

/** On a cell that follows the pointer, and that glides from there to its place (#947, D3). */
export const LIFTED = 'wj-grid-lifted';

/**
 * The cells with a column position, those of the group rows that stay in view among them. An element
 * that the app shows in a cell can have a `data-col` of its own.
 */
export const COLUMN_CELL = ':is([data-wj-grid-cell], .stuck-groups > .row > .cell)[data-col]';

type CellsPort<T> = Pick<ColumnDragPort<T>, 'host' | 'columnModel' | 'filterCellOf'>;

/** The cell of a group in the header. */
export interface GroupCell {
  readonly element: HTMLElement;
  /** The header row it is in, from the top. */
  readonly row: number;
  /** The shown columns it covers. */
  readonly columnIds: readonly string[];
}

/** The elements of this grid, without those of a grid inside it. */
export function ownElements(host: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.closest('wj-grid') === host,
  );
}

export function groupCellsOf<T>(port: Pick<CellsPort<T>, 'host' | 'columnModel'>): GroupCell[] {
  const { host, columnModel } = port;
  const elements = new Map(
    ownElements(host, '[data-wj-grid-group]').map((cell) => [cell.dataset['wjGridGroup'], cell]),
  );
  const shownIds = columnModel.resolved().map(({ id }) => id);
  const cells: GroupCell[] = [];
  columnModel.headerPlan().groupRows.forEach((items, row) => {
    for (const item of items) {
      const element = item.kind === 'group' ? elements.get(item.key) : undefined;
      if (element) {
        const columnIds = shownIds.slice(item.firstColumn, item.firstColumn + item.span);
        cells.push({ element, row, columnIds });
      }
    }
  });
  return cells;
}

/**
 * Every cell that is only of the columns `unitIds` (#947, D1): their headers, filters and cells, and
 * the group cells of `headerRow`, the row that was pressed, and of those below it.
 */
export function cellsOfUnit<T>(
  port: CellsPort<T>,
  unitIds: ReadonlySet<string>,
  headerRow: HTMLElement,
): HTMLElement[] {
  const isOfUnit = (ids: readonly string[]): boolean => ids.every((id) => unitIds.has(id));
  const filterCells = Array.from(unitIds, (id) => port.filterCellOf(id)).filter(
    (cell) => cell !== null,
  );
  const groupCells = groupCellsOf(port)
    .filter(({ element, columnIds }) => isOfUnit(columnIds) && !isBefore(element, headerRow))
    .map(({ element }) => element);
  return [...columnCells(port, isOfUnit), ...filterCells, ...groupCells];
}

/** The cells with a column position; one over several columns counts for all of them (#288). */
function columnCells<T>(
  { host, columnModel }: CellsPort<T>,
  isOfUnit: (ids: readonly string[]) => boolean,
): HTMLElement[] {
  const shownIds = columnModel.resolved().map(({ id }) => id);
  const selectors = shownIds.flatMap((id, position) =>
    isOfUnit([id]) ? [`${COLUMN_CELL}[data-col="${position}"]`] : [],
  );
  if (selectors.length === 0) {
    return [];
  }
  return ownElements(host, selectors.join()).filter((cell) => {
    const first = Number(cell.dataset['col']);
    const span = Number(cell.getAttribute('aria-colspan') ?? 1);
    return isOfUnit(shownIds.slice(first, first + span));
  });
}

/** Whether `element` ends before `row` starts, in the page. */
function isBefore(element: HTMLElement, row: HTMLElement): boolean {
  return (row.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
}
