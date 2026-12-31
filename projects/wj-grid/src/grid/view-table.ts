import { type Signal, isDevMode } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import { isControlColumn } from '../core/logic/control-columns';
import { GroupFooter } from '../core/logic/group-footer';
import { type DataItem, GroupRow, isAppRow } from '../core/logic/group-rows';
import type { TotalRow } from '../core/logic/total-row';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type {
  WjGridTable,
  WjGridTableColumn,
  WjGridTableOptions,
  WjGridTableRow,
} from '../core/model/wj-grid-table';
import type { ColumnModel } from './column-model';
import type { GridColumns } from './grid-columns';
import { TableCells, type TableCellsInputs } from './table-cells';
import type { RowModel } from './row-model';

/** What {@link ViewTable} reads. */
export interface ViewTableInputs<T> extends TableCellsInputs<T> {
  readonly intl: Pick<WjGridIntl, 'locale'>;
  readonly columnModel: Pick<ColumnModel<T>, 'allResolved' | 'cardColumns' | 'pinnedWidth'>;
  /** The columns of the app, which are not those shown while the grid is pivoted (#888, D15). */
  readonly appColumns: Pick<GridColumns<T>, 'allResolved' | 'notHidden' | 'sides'>;
  readonly isPivoted: Signal<boolean>;
  readonly rowModel: Pick<RowModel<T>, 'itemsOf' | 'rowGroups' | 'treeRows' | 'viewRows'>;
  /** A server has rows that are not here. */
  readonly hasMoreRows: () => boolean;
  /** Not a row that is one cell (#288). */
  readonly hasCells: (row: T) => boolean;
  readonly rowKey: (row: T) => unknown;
  readonly isSelected: (key: unknown) => boolean;
  readonly isRtl: () => boolean;
}

/** Where a row is in a table, and what it is. */
type RowPlace = Pick<WjGridTableRow, 'kind' | 'level' | 'isOpen'>;

const IN_LIST: RowPlace = { kind: 'row', level: 0, isOpen: true };
const PINNED: RowPlace = { kind: 'pinned', level: 0, isOpen: true };
/** The last row of a pivot, which has the totals of all the others. */
const TOTAL: RowPlace = { kind: 'footer', level: 0, isOpen: true };

/** Makes the plain data of the view, on every page, with what is closed (#290, D1 to D5). */
export class ViewTable<T> {
  constructor(private readonly inputs: ViewTableInputs<T>) {}

  read(options: WjGridTableOptions<T>): WjGridTable {
    const columns = this.columnsFor(options);
    const { columnModel, intl, isPivoted, isRtl } = this.inputs;
    return {
      locale: intl.locale(),
      isRtl: isRtl(),
      ...(isPivoted() && options.rows === undefined ? { isPivoted: true } : {}),
      columns: columns.map((column): WjGridTableColumn => ({
        id: column.id,
        header: column.header,
        width: columnModel.pinnedWidth(column),
      })),
      rows: this.rowsFor(options.rows, new TableCells(columns, this.inputs)),
    };
  }

  private columnsFor({
    columnIds,
    rows,
  }: WjGridTableOptions<T>): readonly WjGridResolvedColumn<T>[] {
    const { appColumns, columnModel, isPivoted } = this.inputs;
    if (!isPivoted()) {
      const shown = columnIds ? columnModel.allResolved() : this.shownColumns();
      return chosen(shown.filter(hasData), columnIds);
    }
    if (rows === undefined) {
      const made = columnIds ? columnModel.allResolved() : columnModel.cardColumns();
      // They have no value of their own: the pivot has it.
      return chosen(
        made.filter(({ source }) => !isControlColumn(source)),
        columnIds,
      );
    }
    // Rows of the app have nothing under the columns of the pivot.
    const ofApp = columnIds ? appColumns.allResolved() : appColumns.notHidden();
    return chosen(ofApp.filter(hasData), columnIds);
  }

  /** Those of a card, which do not depend on the width, after those that say the group (D2). */
  private shownColumns(): readonly WjGridResolvedColumn<T>[] {
    const shown = this.inputs.columnModel.cardColumns();
    const ids = new Set(shown.map(({ id }) => id));
    const grouped = this.inputs.rowModel.rowGroups.shownColumns().filter(({ id }) => !ids.has(id));
    return [...grouped, ...shown];
  }

  private rowsFor(
    rows: WjGridTableOptions<T>['rows'],
    cells: TableCells<T>,
  ): readonly WjGridTableRow[] {
    if (rows !== undefined && rows !== 'selected') {
      return this.listOf(rows, cells);
    }
    this.warnOfMissingRows();
    return rows === 'selected' ? this.listOf(this.selectedRows(), cells) : this.view(cells);
  }

  private selectedRows(): readonly T[] {
    const { isSelected, rowKey } = this.inputs;
    return this.rowsOfApp().filter((row) => isSelected(rowKey(row)));
  }

  /** Those that pass the filters, in the order of the view. */
  private rowsOfApp(): readonly T[] {
    const { isPivoted, rowModel } = this.inputs;
    const { rowGroups, treeRows } = rowModel;
    if (treeRows.isOn()) {
      const { nodes } = treeRows.allOpen();
      return nodes.filter(({ key }) => !treeRows.isContext(key)).map(({ row }) => row);
    }
    // The groups of a pivot do not show theirs.
    return isPivoted()
      ? rowModel.viewRows()
      : rowGroups.allItems().filter((item) => isAppRow(item));
  }

  private listOf(rows: readonly T[], cells: TableCells<T>): readonly WjGridTableRow[] {
    return this.rowsOf(rows, IN_LIST, cells);
  }

  private warnOfMissingRows(): void {
    if (isDevMode() && this.inputs.hasMoreRows()) {
      const way = this.inputs.isPivoted() ? '' : '; give all of them in "rows"';
      console.warn(`wj-grid: getTable() has only the rows loaded from the server${way}.`);
    }
  }

  private view(cells: TableCells<T>): readonly WjGridTableRow[] {
    const { rowModel } = this.inputs;
    const rows = rowModel.treeRows.isOn() ? this.treeRows(cells) : this.groupedRows(cells);
    const pinned = (section: 'top' | 'bottom'): readonly WjGridTableRow[] =>
      rowModel
        .itemsOf(section)
        .map((item) =>
          isAppRow(item)
            ? { ...PINNED, cells: cells.ofPinned(item) }
            : { ...TOTAL, cells: cells.ofGroup(item as TotalRow<T>) },
        );
    return [...pinned('top'), ...rows, ...pinned('bottom')];
  }

  /** The rows in their groups; without groups the rows alone. */
  private groupedRows(cells: TableCells<T>): readonly WjGridTableRow[] {
    const { rowGroups } = this.inputs.rowModel;
    let level = 0;
    return rowGroups.allItems().flatMap((item: DataItem<T>) => {
      if (isAppRow(item)) {
        return this.rowsOf([item], { ...IN_LIST, level }, cells);
      }
      if (item instanceof GroupFooter) {
        const place = { kind: 'footer', level: item.group.level, isOpen: true } as const;
        return [{ ...place, cells: cells.ofGroup(item) }];
      }
      if (!(item instanceof GroupRow)) {
        return [];
      }
      level = item.level;
      const isOpen = !rowGroups.canOpen(item) || rowGroups.isOpen(item);
      const place = { kind: 'group', level: level - 1, isOpen } as const;
      return [{ ...place, cells: cells.ofGroup(item) }];
    });
  }

  private treeRows(cells: TableCells<T>): readonly WjGridTableRow[] {
    const { treeRows } = this.inputs.rowModel;
    const { nodes, places } = treeRows.allOpen();
    return nodes.map((node, index) => {
      const isOpen = treeRows.childrenOf(node).length === 0 || treeRows.isOpen(node.key);
      const kind = treeRows.isContext(node.key) ? 'context' : 'row';
      return { kind, level: places[index].level - 1, isOpen, cells: cells.of(node.row) };
    });
  }

  private rowsOf(
    rows: readonly T[],
    place: RowPlace,
    cells: TableCells<T>,
  ): readonly WjGridTableRow[] {
    return rows
      .filter((row) => this.inputs.hasCells(row))
      .map((row) => ({ ...place, cells: cells.of(row) }));
  }
}

/** Whether a column has something to write: not one of buttons, nor of the grid's own controls. */
function hasData<T>({ source }: WjGridResolvedColumn<T>): boolean {
  const { field, value, format } = source;
  return !isControlColumn(source) && (field ?? value ?? format) !== undefined;
}

/** The columns with these ids, in their order; without ids all of them. */
function chosen<T>(
  columns: readonly WjGridResolvedColumn<T>[],
  ids: readonly string[] | undefined,
): readonly WjGridResolvedColumn<T>[] {
  if (!ids) {
    return columns;
  }
  const byId = new Map(columns.map((column) => [column.id, column]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (isDevMode() && unknown.length > 0) {
    console.warn(
      `wj-grid: getTable() has no column with data "${unknown.join('", "')}"; left out.`,
    );
  }
  return ids.flatMap((id) => byId.get(id) ?? []);
}
