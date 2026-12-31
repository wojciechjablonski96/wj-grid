import { type Signal, computed } from '@angular/core';
import type { Pivot } from '../core/contracts/pivot-port';
import type { ChartCells, ChartColumn, ChartRow, ChartSource } from '../core/logic/chart-cells';
import { chainOf } from '../core/logic/column-groups';
import { isControlColumn } from '../core/logic/control-columns';
import { GroupFooter } from '../core/logic/group-footer';
import { type DataItem, GroupRow } from '../core/logic/group-rows';
import { areSameKeys } from '../core/logic/row-selection';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { CellSelection } from '../features/cell-selection/cell-selection';
import type { ColumnModel } from './column-model';
import type { FullWidthRows } from './full-width-rows';
import { type GroupTotal, NO_TOTAL } from './row-groups';
import type { RowModel } from './row-model';

/** What {@link ChartReads} reads of the grid. */
export interface ChartReadsInputs<T> {
  readonly columnModel: Pick<ColumnModel<T>, 'allResolved' | 'declaredGroups' | 'resolved'>;
  readonly rowModel: Pick<RowModel<T>, 'items' | 'rowGroups' | 'rowsInView' | 'treeRows'>;
  readonly selection: Pick<CellSelection<T>, 'rect'>;
  readonly fullWidthRows: Pick<FullWidthRows<T>, 'hasCells' | 'isFullWidth'>;
  /** The pivot that is shown. */
  readonly pivot: Signal<Pivot<T> | null>;
  readonly rowKey: (row: T) => unknown;
  /** The columns whose cells others cover in a row (#288). */
  coveredIn(row: T): ReadonlySet<string>;
}

const NO_PARTS: ReadonlySet<string> = new Set();

/** The marked cells and the grid as a chart reads them (#891, D5 to D8). */
export class ChartReads<T> {
  /** The marked cells, two at least; the same object while they are the same. */
  readonly marked: Signal<ChartCells | null> = computed(() => this.markedCells(), {
    equal: areSameCells,
  });

  /** Another object once the rows, the groups or the columns change. */
  readonly source = computed<ChartSource>(() => {
    const rows = this.rowsByKey();
    const columns = this.columnsById();
    // Read here, so that other groups make another source.
    this.inputs.rowModel.rowGroups.groups();
    return {
      columns: this.columns(),
      rowsOf: (keys) => keys.flatMap((key) => this.rowWith(key, rows, columns) ?? []),
    };
  });

  /** Those with data, as displayed, and after them the hidden ones; of a pivot, the made ones. */
  private readonly dataColumns = computed(() => {
    const { allResolved, resolved } = this.inputs.columnModel;
    const hidden = allResolved().filter(({ id }) => !this.shownIds().has(id));
    return [...resolved(), ...hidden].filter(({ source }) => !isControlColumn(source));
  });

  private readonly columnsById = computed(
    () => new Map(this.dataColumns().map((column) => [column.id, column])),
  );

  private readonly shownIds = computed(
    () => new Set(this.inputs.columnModel.resolved().map(({ id }) => id)),
  );

  private readonly columns = computed(() => this.dataColumns().map((one) => this.columnOf(one)));

  /** The rows of the app that the filters leave, wherever they are; none in a pivot. */
  private readonly rowsByKey = computed<ReadonlyMap<unknown, T>>(() => {
    const { fullWidthRows, pivot, rowKey } = this.inputs;
    const rows = pivot() ? [] : this.rowsInView();
    return new Map(
      rows.filter((row) => !fullWidthRows.isFullWidth(row)).map((row) => [rowKey(row), row]),
    );
  });

  constructor(private readonly inputs: ChartReadsInputs<T>) {}

  /** Of a tree, those that are shown for the ones under them too. */
  private rowsInView(): readonly T[] {
    const { rowsInView, treeRows } = this.inputs.rowModel;
    return treeRows.isOn() ? treeRows.allOpen().nodes.map(({ row }) => row) : rowsInView();
  }

  private markedCells(): ChartCells | null {
    const { columnModel, rowModel, selection } = this.inputs;
    const rect = selection.rect();
    if (rect === null) {
      return null;
    }
    const items = rowModel.items().slice(rect.firstRow, rect.lastRow + 1);
    // A group and its footer are one row.
    const rowKeys = [...new Set(items.flatMap((item) => this.keyWithValues(item)))];
    const columnIds = columnModel
      .resolved()
      .slice(rect.firstColumn, rect.lastColumn + 1)
      .filter(({ source }) => !isControlColumn(source))
      .map(({ id }) => id);
    return rowKeys.length * columnIds.length > 1 ? { rowKeys, columnIds } : null;
  }

  /** The key of a displayed row, or none when it has no values of its own. */
  private keyWithValues(item: DataItem<T>): readonly unknown[] {
    if (item instanceof GroupRow) {
      return [item.key];
    }
    if (item instanceof GroupFooter) {
      return [item.group.key];
    }
    return this.inputs.fullWidthRows.hasCells(item) ? [this.inputs.rowKey(item)] : [];
  }

  private columnOf(column: WjGridResolvedColumn<T>): ChartColumn {
    const { id, rowHeader, source } = column;
    const { pivot } = this.inputs;
    const shownIds = this.shownIds;
    return {
      id,
      names: [...this.namesAround(source.columnGroup), source.shortHeader ?? column.header],
      isRowHeader: rowHeader,
      get isShown() {
        return shownIds().has(id);
      },
      get parts() {
        return pivot()?.partsOf(id) ?? NO_PARTS;
      },
    };
  }

  /** The headers of a group of columns and of those around it, the outermost first. */
  private namesAround(columnGroup: string | undefined): readonly string[] {
    const groups = this.inputs.columnModel.declaredGroups();
    return chainOf(columnGroup, groups).map((id) => {
      const { header, shortHeader = header } = groups.get(id)!;
      return shortHeader;
    });
  }

  private rowWith(
    key: unknown,
    rows: ReadonlyMap<unknown, T>,
    columns: ReadonlyMap<string, WjGridResolvedColumn<T>>,
  ): ChartRow | null {
    const row = rows.get(key);
    if (row !== undefined) {
      return this.appRow(key, row, columns);
    }
    const group = this.inputs.rowModel.rowGroups.groupWith(key);
    return group && this.groupRow(group, columns);
  }

  private appRow(
    key: unknown,
    row: T,
    columns: ReadonlyMap<string, WjGridResolvedColumn<T>>,
  ): ChartRow {
    const { rowGroups } = this.inputs.rowModel;
    const covered = this.inputs.coveredIn(row);
    const columnAt = (id: string): WjGridResolvedColumn<T> | undefined =>
      covered.has(id) ? undefined : columns.get(id);
    return {
      key,
      get groupKeys() {
        return keysAround(rowGroups.groupOfRow(key));
      },
      names: null,
      cell: (id) => {
        const column = columnAt(id);
        if (!column) {
          return NO_TOTAL;
        }
        const isWrong = column.isWrong(row);
        return { value: isWrong ? null : column.value(row), isWrong };
      },
      text: (id) => columnAt(id)?.text(row) ?? '',
    };
  }

  private groupRow(
    group: GroupRow<T>,
    columns: ReadonlyMap<string, WjGridResolvedColumn<T>>,
  ): ChartRow {
    const { rowGroups } = this.inputs.rowModel;
    const totalAt = (id: string): GroupTotal => {
      const column = columns.get(id);
      return column ? rowGroups.totalIn(group, column) : NO_TOTAL;
    };
    return {
      key: group.key,
      groupKeys: keysAround(group.parent),
      names: chainTo(group).map((one) => rowGroups.texts.labelOf(one)),
      cell: totalAt,
      text: (id) => totalAt(id).text(),
    };
  }
}

/** A group and those around it, the outermost first. */
function chainTo<T>(group: GroupRow<T> | null): readonly GroupRow<T>[] {
  return group === null ? [] : [...chainTo(group.parent), group];
}

function keysAround<T>(group: GroupRow<T> | null): readonly unknown[] {
  return chainTo(group).map(({ key }) => key);
}

function areSameCells(a: ChartCells | null, b: ChartCells | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return areSameKeys(a.rowKeys, b.rowKeys) && areSameKeys(a.columnIds, b.columnIds);
}
