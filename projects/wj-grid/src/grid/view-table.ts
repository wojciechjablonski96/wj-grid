import { isDevMode } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import { isControlColumn } from '../core/logic/control-columns';
import { GroupEnd } from '../core/logic/group-end';
import { GroupFooter } from '../core/logic/group-footer';
import { type DataItem, isAppRow } from '../core/logic/group-rows';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { TreeRow } from '../core/logic/row-tree';
import type {
  WjGridTable,
  WjGridTableColumn,
  WjGridTableOptions,
  WjGridTableRow,
} from '../core/model/wj-grid-table';
import type { ColumnModel } from './column-model';
import { TableCells, type TableCellsInputs } from './table-cells';
import type { RowModel } from './row-model';

/** What {@link ViewTable} reads. */
export interface ViewTableInputs<T> extends TableCellsInputs<T> {
  readonly intl: Pick<WjGridIntl, 'locale'>;
  readonly columnModel: Pick<
    ColumnModel<T>,
    'allResolved' | 'cardColumns' | 'chosenSides' | 'pinnedWidth'
  >;
  readonly rowModel: Pick<RowModel<T>, 'itemsOf' | 'rowGroups' | 'treeRows'>;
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

/** A row of a tree, and how many it is under. */
interface NodePlace<T> {
  readonly node: TreeRow<T>;
  readonly level: number;
}

const IN_LIST: RowPlace = { kind: 'row', level: 0, isOpen: true };
const PINNED: RowPlace = { kind: 'pinned', level: 0, isOpen: true };

/** Makes the plain data of the view, on every page, with what is closed (#290, D1 to D5). */
export class ViewTable<T> {
  constructor(private readonly inputs: ViewTableInputs<T>) {}

  read(options: WjGridTableOptions<T>): WjGridTable {
    const columns = options.columnIds ? this.columnsWith(options.columnIds) : this.shownColumns();
    const { columnModel, intl, isRtl } = this.inputs;
    return {
      locale: intl.locale(),
      isRtl: isRtl(),
      columns: columns.map((column): WjGridTableColumn => ({
        id: column.id,
        header: column.header,
        width: columnModel.pinnedWidth(column),
      })),
      rows: this.rowsFor(options.rows, new TableCells(columns, this.inputs)),
    };
  }

  private columnsWith(ids: readonly string[]): readonly WjGridResolvedColumn<T>[] {
    const columns = this.inputs.columnModel.allResolved().filter(hasData);
    const byId = new Map(columns.map((column) => [column.id, column]));
    const unknown = ids.filter((id) => !byId.has(id));
    if (isDevMode() && unknown.length > 0) {
      console.warn(
        `wj-grid: getTable() has no column with data "${unknown.join('", "')}"; left out.`,
      );
    }
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /** Those of a card, which do not depend on the width, after those that say the group (D2). */
  private shownColumns(): readonly WjGridResolvedColumn<T>[] {
    const shown = this.inputs.columnModel.cardColumns();
    const ids = new Set(shown.map(({ id }) => id));
    const grouped = this.inputs.rowModel.rowGroups.shownColumns().filter(({ id }) => !ids.has(id));
    return [...grouped, ...shown].filter(hasData);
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
    const { rowModel, isSelected, rowKey } = this.inputs;
    const rows = rowModel.treeRows.isOn()
      ? this.treePlaces()
          .filter(({ node }) => !rowModel.treeRows.isContext(node.key))
          .map(({ node }) => node.row)
      : rowModel.rowGroups.allItems().filter((item) => isAppRow(item));
    return rows.filter((row) => isSelected(rowKey(row)));
  }

  private listOf(rows: readonly T[], cells: TableCells<T>): readonly WjGridTableRow[] {
    return this.rowsOf(rows, IN_LIST, cells);
  }

  private warnOfMissingRows(): void {
    if (isDevMode() && this.inputs.hasMoreRows()) {
      console.warn(
        'wj-grid: getTable() has only the rows loaded from the server; give all of them in "rows".',
      );
    }
  }

  private view(cells: TableCells<T>): readonly WjGridTableRow[] {
    const { rowModel } = this.inputs;
    const rows = rowModel.treeRows.isOn() ? this.treeRows(cells) : this.groupedRows(cells);
    const pinned = (section: 'top' | 'bottom'): readonly WjGridTableRow[] =>
      rowModel
        .itemsOf(section)
        .filter((item) => isAppRow(item))
        .map((row) => ({ ...PINNED, cells: cells.ofPinned(row) }));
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
      if (item instanceof GroupEnd) {
        return [];
      }
      level = item.level;
      const place = { kind: 'group', level: level - 1, isOpen: rowGroups.isOpen(item) } as const;
      return [{ ...place, cells: cells.ofGroup(item) }];
    });
  }

  private treeRows(cells: TableCells<T>): readonly WjGridTableRow[] {
    const { treeRows } = this.inputs.rowModel;
    return this.treePlaces().map(({ node, level }) => {
      const isOpen = treeRows.childrenOf(node).length === 0 || treeRows.isOpen(node.key);
      const kind = treeRows.isContext(node.key) ? 'context' : 'row';
      return { kind, level, isOpen, cells: cells.of(node.row) };
    });
  }

  /** Each row of the tree before those under it; no call in a call, as a tree may be deep. */
  private treePlaces(): readonly NodePlace<T>[] {
    const { treeRows } = this.inputs.rowModel;
    const places: NodePlace<T>[] = [];
    const left = lastFirst(treeRows.siblingsUnder(null), 0);
    while (left.length > 0) {
      const place = left.pop()!;
      places.push(place);
      const under = lastFirst(treeRows.childrenOf(place.node), place.level + 1);
      under.forEach((below) => left.push(below));
    }
    return places;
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

/** The end of a list is where one takes from. */
function lastFirst<T>(nodes: readonly TreeRow<T>[], level: number): NodePlace<T>[] {
  return nodes.map((node) => ({ node, level })).reverse();
}

/** Whether a column has something to write: not one of buttons, nor of the grid's own controls. */
function hasData<T>({ source }: WjGridResolvedColumn<T>): boolean {
  const { field, value, format } = source;
  return !isControlColumn(source) && (field ?? value ?? format) !== undefined;
}
