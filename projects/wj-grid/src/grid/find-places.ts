import { type DestroyRef, type Signal, computed } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { DrawnValue, FindColumn, FindPort, FindRow } from '../core/contracts/find-port';
import type { FocusCommands } from '../core/contracts/focus-commands';
import { isControlColumn } from '../core/logic/control-columns';
import { type DataItem, GroupRow, isAppRow } from '../core/logic/group-rows';
import { type RowSection, rowOf } from '../core/logic/row-sections';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import type { RowGrouping } from '../features/row-grouping/row-grouping';
import type { TreeToggle } from '../features/tree/tree-toggle';
import type { FlashRow } from './cell-flash';
import type { ColumnModel } from './column-model';
import type { ColumnSpans } from './column-spans';
import { warnOfSecondFind } from './dev-warnings';
import type { GridPager } from './grid-pager';
import type { RowModel } from './row-model';

/** What {@link FindPlaces} reads and moves in the grid. */
export interface FindPlacesInputs<T> {
  readonly host: HTMLElement;
  readonly destroyRef: Pick<DestroyRef, 'onDestroy'>;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
  /** Whether the body has rows, and not the slot of another state. */
  readonly hasRows: Signal<boolean>;
  readonly rowModel: Pick<
    RowModel<T>,
    | 'counts'
    | 'hasMoreRows'
    | 'itemsOf'
    | 'itemsFrom'
    | 'keys'
    | 'rowGroups'
    | 'shownIndexOf'
    | 'startsAtFirstRow'
    | 'treeRows'
  >;
  readonly rowKey: (row: T) => unknown;
  readonly columnModel: Pick<ColumnModel<T>, 'allResolved' | 'resolved' | 'rowName'>;
  readonly isCards: Signal<boolean>;
  /** The columns of a card, its title first. */
  readonly cardColumns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly hasCardTemplate: Signal<boolean>;
  readonly columnSpans: Pick<ColumnSpans<T>, 'coveredIn'>;
  readonly isFullWidth: (row: T) => boolean;
  /** Whether a finger selects no text in the cells, or in the cards. */
  readonly isTextLocked: Signal<boolean>;
  readonly drawnRows: Signal<readonly FlashRow<T>[]>;
  readonly drawnColumns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly isEditing: (rowKey: unknown, columnId: string) => boolean;
  readonly cellAt: (row: number, column: number) => HTMLElement | null;
  readonly valueElement: (row: number, columnId: string) => HTMLElement | null;
  /** How far the data rows are scrolled under what covers them, in px; not more than 0 at rest. */
  readonly scrolledPast: () => number;
  /** The displayed row at that distance from the first one, in px. */
  readonly indexAt: (distance: number) => number;
  readonly rowGrouping: Pick<RowGrouping<T>, 'openAround'>;
  readonly treeToggle: Pick<TreeToggle<T>, 'openAround'>;
  readonly pager: Pick<GridPager, 'showRow'>;
  readonly focus: Pick<FocusCommands, 'activate'>;
  /** Runs an action of a component next to the grid; nothing in a destroyed one. */
  readonly act: (run: () => void) => void;
}

/**
 * The grid's side of `wj-grid-find` (#882, D16): what there is to look in, what of it is drawn, and
 * the way to one of its cells. Its signals are read by the component only, so a grid without one
 * computes nothing.
 */
export class FindPlaces<T> implements FindPort {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;

  readonly rows = computed<readonly FindRow[]>(() =>
    this.inputs.hasRows()
      ? [
          ...this.rowsOf('top', this.inputs.rowModel.itemsOf('top')),
          ...this.rowsOf('data', this.dataItems()),
          ...this.rowsOf('bottom', this.inputs.rowModel.itemsOf('bottom')),
        ]
      : [],
  );

  readonly columns = computed<readonly FindColumn[]>(() => {
    const places = new Map(this.inputs.columnModel.allResolved().map(({ id }, at) => [id, at]));
    return this.shownColumns().map((column) => ({
      id: column.id,
      header: column.header,
      namesRow: column.rowHeader,
      place: places.get(column.id)!,
      text: (row) => column.text(row as T),
    }));
  });

  readonly isCardWhole = computed(() => this.inputs.isCards() && this.inputs.hasCardTemplate());

  readonly hasMoreRows = computed(() => {
    const { rowModel } = this.inputs;
    return rowModel.hasMoreRows() || rowModel.treeRows.hasRowsToLoad();
  });

  readonly canPaintText = computed(() => !this.inputs.isTextLocked());

  /** The place of each data row in {@link rows}, by its key. */
  private readonly dataPlaces = computed<ReadonlyMap<unknown, number>>(
    () =>
      new Map(
        this.rows().flatMap(({ section, key }, at) => (section === 'data' ? [[key, at]] : [])),
      ),
  );

  private isBound = false;

  constructor(private readonly inputs: FindPlacesInputs<T>) {
    this.host = inputs.host;
    this.intl = inputs.intl;
    this.announcer = inputs.announcer;
  }

  bind(onGone: () => void): (() => void) | null {
    if (this.isBound) {
      warnOfSecondFind();
      return null;
    }
    this.isBound = true;
    const forget = this.inputs.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.isBound = false;
    };
  }

  coverOf({ section, row }: FindRow): (columnId: string) => boolean {
    const { columnSpans, isFullWidth } = this.inputs;
    const item = row as T;
    // A card has room for columns that the table has not, so it is asked for by itself.
    if (section === 'data' && isFullWidth(item)) {
      return () => true;
    }
    const covered = columnSpans.coveredIn(item, section);
    return (columnId) => covered.has(columnId);
  }

  firstInView(): number {
    if (this.inputs.scrolledPast() <= 0 && this.inputs.rowModel.startsAtFirstRow()) {
      return 0;
    }
    for (const item of this.itemsInView()) {
      const row = firstRowIn(item);
      const place = row === null ? undefined : this.dataPlaces().get(this.inputs.rowKey(row));
      if (place !== undefined) {
        return place;
      }
    }
    return this.startOf('bottom');
  }

  /** The first data row in view, or the first one of the group there; `null` without rows. */
  firstRowInView(): T | null {
    for (const item of this.itemsInView()) {
      const row = firstRowIn(item);
      if (row !== null) {
        return row;
      }
    }
    return null;
  }

  drawn(): readonly DrawnValue[] {
    const { drawnRows, drawnColumns } = this.inputs;
    const columnIds = this.isCardWhole()
      ? [null]
      : drawnColumns()
          .filter(({ source }) => !isControlColumn(source))
          .map(({ id }) => id);
    return drawnRows().flatMap((drawnRow) => {
      const row = this.placeOfDrawn(drawnRow);
      if (row === undefined) {
        return [];
      }
      return columnIds.map((columnId) => ({
        row,
        columnId,
        element: () => this.drawnElement(drawnRow, columnId),
      }));
    });
  }

  private drawnElement(row: FlashRow<T>, columnId: string | null): HTMLElement | null {
    const { cellAt, isEditing, valueElement } = this.inputs;
    if (columnId === null) {
      return cellAt(row.logicalRow, 0);
    }
    const isEdited = row.section === 'data' && isEditing(row.key, columnId);
    return isEdited ? null : valueElement(row.logicalRow, columnId);
  }

  show(row: FindRow, columnId: string | null): boolean {
    let isShown = false;
    this.inputs.act(() => {
      isShown = this.goTo(row, columnId);
    });
    return isShown;
  }

  nameOf({ row }: FindRow): string {
    return this.inputs.columnModel.rowName()(row as T);
  }

  private goTo(row: FindRow, columnId: string | null): boolean {
    const column = this.shownColumnOf(columnId);
    if (column < 0 || (row.section === 'data' && !this.bringIn(row.key))) {
      return false;
    }
    const index = this.shownKeys(row.section).indexOf(row.key);
    if (index < 0) {
      return false;
    }
    this.inputs.focus.activate(
      { row: rowOf(row.section, index, this.inputs.rowModel.counts()), column },
      { reveal: 'nearest', moved: true, revealedColumn: columnId },
    );
    return true;
  }

  /** Opens what a data row is in and turns to its page; `false` when the grid has it no more. */
  private bringIn(key: unknown): boolean {
    const { rowGrouping, treeToggle, rowModel, pager } = this.inputs;
    rowGrouping.openAround(key);
    treeToggle.openAround(key);
    const index = rowModel.shownIndexOf(key);
    if (index >= 0) {
      pager.showRow(index);
    }
    return index >= 0;
  }

  /** The place among the columns of the table; 0 for a card, which is one cell. */
  private shownColumnOf(columnId: string | null): number {
    if (this.inputs.isCards()) {
      return 0;
    }
    return this.inputs.columnModel.resolved().findIndex(({ id }) => id === columnId);
  }

  private shownKeys(section: RowSection): readonly unknown[] {
    const { rowModel, rowKey } = this.inputs;
    return section === 'data'
      ? rowModel.keys()
      : rowModel.itemsOf(section).map((row) => rowKey(row as T));
  }

  private rowsOf(section: RowSection, items: readonly DataItem<T>[]): readonly FindRow[] {
    return items.filter(isAppRow).map((row) => ({ section, key: this.inputs.rowKey(row), row }));
  }

  /** The data rows as if all were open. */
  private dataItems(): readonly DataItem<T>[] {
    const { treeRows, rowGroups } = this.inputs.rowModel;
    return treeRows.isOn() ? treeRows.rowsToFind() : rowGroups.allItems();
  }

  private shownColumns(): readonly WjGridResolvedColumn<T>[] {
    const { isCards, cardColumns, columnModel } = this.inputs;
    const columns = isCards() ? cardColumns() : columnModel.resolved();
    return columns.filter(({ source }) => !isControlColumn(source));
  }

  private placeOfDrawn({ section, key, logicalRow }: FlashRow<T>): number | undefined {
    if (section === 'data') {
      return this.dataPlaces().get(key);
    }
    const firstRow = rowOf(section, 0, this.inputs.rowModel.counts());
    return this.startOf(section) + logicalRow - firstRow;
  }

  /** The lines from the first one in view on. */
  private itemsInView(): readonly DataItem<T>[] {
    const { rowModel, scrolledPast, indexAt } = this.inputs;
    return rowModel.itemsFrom(indexAt(Math.max(0, scrolledPast())));
  }

  /** The place of the first pinned row of a side. */
  private startOf(section: 'top' | 'bottom'): number {
    const { bottom } = this.inputs.rowModel.counts();
    return section === 'top' ? 0 : this.rows().length - bottom;
  }
}

/** The row itself, or the first one of a group as displayed; `null` for another line of a group. */
function firstRowIn<T>(item: DataItem<T>): T | null {
  if (isAppRow(item)) {
    return item;
  }
  if (!(item instanceof GroupRow)) {
    return null;
  }
  for (const group of item.groups) {
    const row = firstRowIn<T>(group);
    if (row !== null) {
      return row;
    }
  }
  return item.rows[0] ?? null;
}
