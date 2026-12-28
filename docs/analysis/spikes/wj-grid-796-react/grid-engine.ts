import type { FocusPort } from '../../../../projects/wj-grid/src/core/contracts/focus-port';
import type { KeyHandler } from '../../../../projects/wj-grid/src/core/contracts/key-handler';
import { WJ_GRID_EN } from '../../../../projects/wj-grid/src/core/i18n/wj-grid-texts';
import {
  type GridPosition,
  cellFocusAt,
  rowOfFocus,
} from '../../../../projects/wj-grid/src/core/logic/grid-navigation';
import { lastRow } from '../../../../projects/wj-grid/src/core/logic/row-sections';
import type { WjGridColumnBase } from '../../../../projects/wj-grid/src/core/model/wj-grid-column-base';
import type { WjGridSortKey } from '../../../../projects/wj-grid/src/core/model/wj-grid-sort';
import { GridAnnouncer } from '../../../../projects/wj-grid/src/core/services/grid-announcer';
import { GridFocus } from '../../../../projects/wj-grid/src/features/focus/grid-focus';
import { GridSorting } from '../../../../projects/wj-grid/src/features/sorting/grid-sorting';
import { ColumnModel } from '../../../../projects/wj-grid/src/grid/column-model';
import { KeyRouter } from '../../../../projects/wj-grid/src/grid/key-router';
import { RowModel } from '../../../../projects/wj-grid/src/grid/row-model';
import { type WritableSignal, computed, signal } from './signals';

/** The height of a row and of the header, in px. */
export const ROW_HEIGHT = 32;
/** Rows drawn above and below the view. */
const OVERSCAN = 4;

/** A row the grid draws. */
export interface DrawnRow<T> {
  readonly row: T;
  readonly key: unknown;
  /** Its place among the data rows; the logical row is one more. */
  readonly index: number;
}

export interface EngineInputs<T, Column> {
  readonly rows: WritableSignal<readonly T[]>;
  readonly columns: WritableSignal<readonly Column[]>;
  readonly sort: WritableSignal<readonly WjGridSortKey[]>;
  readonly rowId: (row: T) => unknown;
  /** The user sorted. */
  readonly sorted: (sort: readonly WjGridSortKey[]) => void;
}

/**
 * The grid without a framework: what `WjGrid` builds in its fields, for the few parts of the
 * trial. A component gives it the inputs and the element, draws `view()`, passes the events on and
 * calls `rendered()` after each render.
 */
export class GridEngine<T, Column extends WjGridColumnBase<T>> {
  private host: HTMLElement | null = null;
  private readonly cleanUps: (() => void)[] = [];

  private readonly scrollTop = signal(0);
  private readonly height = signal(0);
  private readonly width = signal(0);

  readonly announcer = new GridAnnouncer();

  private readonly intl = {
    texts: computed(() => WJ_GRID_EN.texts),
    locale: computed(() => WJ_GRID_EN.locale),
  };

  private readonly columnModel;
  private readonly rowModel;
  private readonly focus;
  private readonly sorting;
  private readonly router;

  constructor(private readonly inputs: EngineInputs<T, Column>) {
    this.columnModel = this.columnModelOf(inputs);
    this.rowModel = this.rowModelOf(inputs);
    this.focus = new GridFocus<T>(this.focusPort());
    this.sorting = new GridSorting<T>(inputs.sort, {
      intl: this.intl,
      announcer: this.announcer,
      columnModel: this.columnModel,
      sortKeys: this.rowModel.sortKeys,
      sortState: this.rowModel.sortState,
      maxSortKeys: this.rowModel.maxSortKeys,
      focus: this.focus,
      written: () => inputs.sorted(inputs.sort()),
    });
    this.router = this.routerOf();
  }

  /** Everything the component draws; the same object while nothing in it changed. */
  readonly view = computed(() => ({
    columns: this.columnModel.resolved() as unknown as readonly { id: string; source: Column }[],
    layout: this.columnModel.layout(),
    tableMinWidth: this.columnModel.tableMinWidth(),
    rows: this.drawnRows(),
    rowCount: this.rowModel.keys().length,
    sortState: this.rowModel.sortState(),
    active: this.focus.active(),
    announcement: this.announcer.announcement(),
  }));

  textOf(columnIndex: number, row: T): string {
    return this.columnModel.resolved()[columnIndex].text(row);
  }

  /** The rows in view, and that of the active cell wherever it is: it holds the focus. */
  private readonly drawnRows = computed(
    (): readonly DrawnRow<T>[] => {
      const keys = this.rowModel.keys();
      const first = Math.max(0, Math.floor(this.scrollTop() / ROW_HEIGHT) - OVERSCAN);
      const end = Math.min(
        keys.length,
        Math.ceil((this.scrollTop() + this.height()) / ROW_HEIGHT) + OVERSCAN,
      );
      const indexes = Array.from({ length: Math.max(0, end - first) }, (_, at) => first + at);
      const active = (rowOfFocus(this.focus.active())?.row ?? 0) - 1;
      if (active >= 0 && active < first) {
        indexes.unshift(active);
      } else if (active >= end && active < keys.length) {
        indexes.push(active);
      }
      return indexes.map((index) => ({
        row: this.rowModel.rowAt(index)!,
        key: keys[index],
        index,
      }));
    },
    { equal: sameRows },
  );

  /** The component is in the page. The returned call undoes it; it may come back (StrictMode). */
  attach(host: HTMLElement): () => void {
    this.host = host;
    const measure = (): void => {
      this.height.set(host.clientHeight);
      this.width.set(host.clientWidth);
    };
    const resized = new ResizeObserver(measure);
    resized.observe(host);
    measure();
    this.focus.observeWidgets();
    return () => {
      resized.disconnect();
      this.announcer.cancel();
      this.cleanUps.splice(0).forEach((cleanUp) => cleanUp());
    };
  }

  /**
   * After each render: focus goes where the active cell is, and the cell comes into view. Not
   * after a render of an older state, whose rows may not have the active cell: another follows.
   */
  rendered(shown: ReturnType<typeof this.view>): void {
    if (shown === this.view()) {
      this.focus.sync();
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    this.router.route(event);
  }

  onFocusIn(event: FocusEvent): void {
    this.focus.onFocusIn(event);
  }

  onFocusOut(event: FocusEvent): void {
    this.focus.onFocusOut(event);
  }

  onScroll(): void {
    this.scrollTop.set(this.host?.scrollTop ?? 0);
  }

  /** A click on a header sorts, as `WjGrid` does it. */
  onClick(event: MouseEvent): void {
    const cell = this.ownCell(event.target);
    const column = this.columnModel.resolved()[Number(cell?.dataset['col'])];
    if (cell?.dataset['row'] === '0' && column?.source.sortable) {
      this.sorting.sortFromHeader(column.id, event.shiftKey);
    }
  }

  private ownCell(target: EventTarget | null): HTMLElement | null {
    const cell = target instanceof Element && target.closest<HTMLElement>('[data-wj-grid-cell]');
    return cell && cell.closest('wj-grid') === this.host ? cell : null;
  }

  private cellAt(row: number, column: number): HTMLElement | null {
    return (
      this.host?.querySelector(`[data-wj-grid-cell][data-row="${row}"][data-col="${column}"]`) ??
      null
    );
  }

  private activeAt({ row, column }: GridPosition) {
    const ids = this.columnModel.resolved().map(({ id }) => id);
    return cellFocusAt(row, column, this.rowModel.sectionKeys(), ids, 'navigation');
  }

  /** Where a Page key goes: the rows in view, less the header and one. */
  private pageTarget(row: number, direction: 1 | -1): number {
    const page = Math.max(1, Math.floor(this.height() / ROW_HEIGHT) - 2);
    const last = lastRow(this.rowModel.counts());
    return Math.min(last, Math.max(row === 0 ? 0 : 1, row + direction * page));
  }

  private columnModelOf(inputs: EngineInputs<T, Column>): ColumnModel<T> {
    return new ColumnModel<T>(
      {
        columns: inputs.columns as never,
        columnGroups: signal([]),
        reorderColumns: signal(false),
        pinColumns: signal(false),
        hostWidth: this.width,
        contentWidth: this.width,
        rootFontSize: signal(16),
        intl: this.intl as never,
      },
      {
        order: signal([]),
        visibility: signal({}),
        pinning: signal({}),
        widths: signal({}),
        openColumnGroups: signal({}),
      },
    );
  }

  private rowModelOf(inputs: EngineInputs<T, Column>): RowModel<T> {
    return new RowModel<T>(
      {
        rows: inputs.rows,
        pinnedTopRows: signal([]),
        pinnedBottomRows: signal([]),
        rowKey: inputs.rowId,
        sort: inputs.sort,
        filters: signal({}),
        quickFilter: signal(''),
        searchedColumns: this.columnModel.searched,
        rowFilter: signal(undefined),
        columns: inputs.columns as never,
        groupBy: signal([]),
        openRowGroups: signal({}),
        rowGroupsOpenByDefault: signal(false),
        rowGroupFooters: signal(false),
        parentId: signal(undefined),
        lazyChildren: signal(undefined),
        openRows: signal({}),
        rowsOpenByDefault: signal(false),
        sortableIds: this.columnModel.sortableIds,
        intl: this.intl as never,
        range: signal(null),
        remote: signal(null),
      },
      'trial',
    );
  }

  private focusPort(): FocusPort<T> {
    const hostNow = (): HTMLElement => this.host!;
    const injector = { get: () => ({ onDestroy: (run: () => void) => this.cleanUps.push(run) }) };
    return {
      get host(): HTMLElement {
        return hostNow();
      },
      injector: injector as never,
      staysOpen: () => false,
      state: computed(() => (this.rowModel.keys().length > 0 ? 'rows' : 'empty')),
      layout: signal('table' as const),
      homeColumn: signal(null),
      rowKeys: this.rowModel.sectionKeys,
      columnModel: this.columnModel,
      gestures: { current: signal(null), tooltipSuppressed: signal(false) },
      cellTooltip: {
        tooltipTarget: () => null,
        showTooltip: () => undefined,
        hideIfOpen: () => undefined,
        isOpenElsewhere: () => false,
      },
      activeAt: (position) => this.activeAt(position),
      cellAt: (row, column) => this.cellAt(row, column),
      spanAt: (_row, column) => ({ first: column, last: column }),
      stateCell: () => null,
      groupCellAt: () => null,
      filterRow: signal(false),
      filterCellOf: () => null,
      openDetails: signal(new Set()),
      hasOpenDetail: () => false,
      detailCellAt: () => null,
      scrollDetail: () => false,
      ownFocusTarget: (target) => this.ownCell(target),
      isRtl: () => this.host !== null && getComputedStyle(this.host).direction === 'rtl',
      pageTarget: (row, direction) => this.pageTarget(row, direction),
      inStuckRow: (row) => row === 0,
    };
  }

  private routerOf(): KeyRouter {
    const pass: KeyHandler = { onKey: () => 'pass' };
    return new KeyRouter({
      ownFocusTarget: (target) => this.ownCell(target),
      gestures: { current: () => null },
      focus: this.focus,
      sorting: this.sorting,
      editing: { ...pass, edited: () => null, onFieldKey: () => undefined },
      headerMenu: pass,
      rowMoving: pass,
      treeToggle: pass,
      rowDetailToggle: pass,
      cellMenu: pass,
      resizing: pass,
      rowGrouping: pass,
      collapsing: pass,
      cellFill: pass,
      history: pass,
      cellClear: pass,
      clipboard: pass,
      cellSelection: pass,
      rowEditing: pass,
      selection: pass,
    });
  }
}

function sameRows<T>(a: readonly DrawnRow<T>[], b: readonly DrawnRow<T>[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (one, at) => one.row === b[at].row && one.index === b[at].index && one.key === b[at].key,
    )
  );
}
