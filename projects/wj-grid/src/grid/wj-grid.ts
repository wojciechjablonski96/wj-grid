import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  Signal,
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActiveCell, GridPosition, pageRows } from '../core/logic/grid-navigation';
import { WjGridResolvedColumn } from '../core/logic/resolve-column';
import { WjGridAlign, WjGridColumn, WjGridPin } from '../core/model/wj-grid-column';
import { WjGridIntl } from '../core/i18n/wj-grid-intl';
import { WjGridSortDirection, WjGridSortKey } from '../core/model/wj-grid-sort';
import { WjGridHeaderMenu } from '../features/header-menu/wj-grid-header-menu';
import { WjGridColumnChooser } from '../features/column-chooser/wj-grid-column-chooser';
import { WjGridApi } from '../core/model/wj-grid-api';
import { GridContext } from './grid-context';
import { ColumnModel } from './column-model';
import { RowModel } from './row-model';
import { warnInDevMode } from './dev-warnings';
import { GridFocus } from '../features/focus/grid-focus';
import { ClickGate } from './click-gate';
import { GestureList } from './gestures';
import { KeyRouter } from './key-router';
import { GridAnnouncer } from '../core/services/grid-announcer';
import { CellTooltip } from '../features/tooltip/cell-tooltip';
import { ColumnResizing } from '../features/resizing/column-resizing';
import { MoveMode } from '../features/reordering/move-mode';
import { ColumnDrag } from '../features/reordering/column-drag';
import { HeaderMenuState } from '../features/header-menu/header-menu-state';
import { ColumnChooserState } from '../features/column-chooser/column-chooser-state';
import { ColumnPinning } from '../features/pinning/column-pinning';
import { GridSorting } from '../features/sorting/grid-sorting';

/** How much room a row takes: the row height is fixed per density. */
export type WjGridDensity = 'compact' | 'comfortable' | 'spacious';

/** A CSS class, or several, or nothing. */
export type WjGridClass = string | string[] | null | undefined;

/** Row heights in rem; the header row too, unless a header has a menu (HEADER_MIN_HEIGHT). */
const ROW_HEIGHT: Record<WjGridDensity, number> = {
  compact: 2,
  comfortable: 2.5,
  spacious: 3.5,
};

/**
 * The least height of the header row when a column sorts or resizes, in rem: 48 px of cell at a
 * 16 px root, plus the row's 1 px bottom border, which sits inside its height (#260, D7).
 */
const HEADER_MIN_HEIGHT = 3.0625;

/** Per-grid ids for the elements that describe sortable and resizable headers. */
let nextGridId = 0;

/** What a shown header binds besides its column and size. */
interface HeaderView {
  /** Its alignment, as `justify-content`. */
  readonly justify: string;
  /** Whether it has a header menu. */
  readonly menu: boolean;
  readonly ariaSort: string | null;
  readonly describedBy: string | null;
  /** Its sort direction, or 'none', for the CSS-drawn indicator. */
  readonly sort: WjGridSortDirection | 'none';
  /** Its position among several sort keys, for the indicator; null with one key or none. */
  readonly sortPosition: number | null;
}

/** A header cell is a flex row (text and sort indicator): its alignment as `justify-content`. */
function justifyOf(align: WjGridAlign): string {
  if (align === 'center') {
    return 'center';
  }
  return align === 'end' ? 'flex-end' : 'flex-start';
}

/** A rendered row: the item, its index in the data and its offset from the top of the body. */
interface RenderedRow<T> {
  readonly row: T;
  readonly index: number;
  /** In rem. */
  readonly offset: number;
}

/**
 * The data grid. Rows have a fixed height and only the rows in view (plus a few) are in the DOM,
 * so the number of rows does not matter. The header stays at the top while the body scrolls;
 * the grid scrolls inside its own box, so give it a height. Its width comes from its parent too
 * (`contain: inline-size`), so a column's `hideBelow` cannot feed back into the width: in a flex
 * row give it `flex: 1` or a width.
 *
 * It is a WAI-ARIA `grid` with a single Tab stop: arrows, Home/End, Ctrl+Home/End and
 * PageUp/PageDown move between cells over all rows, rendered or not (Cmd counts as Ctrl). Give it
 * an accessible name with `ariaLabel` or `ariaLabelledby`: an `aria-label` written on
 * `<wj-grid>` itself does not name the grid. Set `rowId` so focus follows a row when the data
 * changes.
 *
 * A column with `sortable` sorts: Enter or a click on its header sorts by it alone (again:
 * reversed); Shift+Enter or Shift+click adds it as a further key (again: reversed, then removed).
 * The sort is the two-way `sort` model; sorts made from the header are announced, and each
 * sortable header describes the keys to screen readers. A sortable or resizable header has a
 * menu (the glyph at its end, Alt+ArrowDown, Shift+F10 or ContextMenu): its sort items sort,
 * reverse, add or remove a key with any pointer, and its caption names the whole sort, keys on
 * hidden columns included.
 *
 * A column with `resizable` has a handle on the trailing edge of its header: drag it with a mouse
 * or a pen, or click it and then click in the header row to place the edge. Ctrl+Enter (Cmd+Enter
 * on macOS) on the header enters the same resize mode: the arrows change the width (Shift: by
 * 4 rem), Home goes to the minimum, End fits the column to its header and rendered cells, Enter or
 * Tab confirms, Delete resets to the declared width and Escape cancels. A double-click on the
 * handle fits and confirms. The result is the two-way `widths` model.
 *
 * A resizable header also has a menu (docs/designs/wj-grid-265-header-menu.md): its glyph, or
 * Alt+ArrowDown, Shift+F10 or the ContextMenu key, opens it. It resizes, fits, resets the column's
 * width or every column's; on a touch screen it is the way to resize.
 *
 * States are content slots: project an element with `wjGridEmpty`, `wjGridLoading` or
 * `wjGridError` and the grid shows it when it applies. All three are created with the grid, shown
 * or not. `rowClass` and `cellClass` add classes you style from global styles; striping and hover
 * use component styles of low weight, so a class selector there wins (docs/analysis/10-wj-grid.md).
 */
@Component({
  selector: 'wj-grid',
  imports: [NgTemplateOutlet, WjGridColumnChooser, WjGridHeaderMenu],
  templateUrl: './wj-grid.html',
  styleUrl: './wj-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // The scrolling box is never a Tab stop of its own (Chromium makes one of a scroll container
    // without tabbable content); focus on it is forwarded to the active cell.
    tabindex: '-1',
    '[class.striped]': 'striped()',
    '[class.wj-grid-dragging]': 'columnModel.draft()?.inMode === false',
    '[class.wj-grid-moving-column]': 'drag.columnDrag() !== null',
    // A finger was the last pointer on the grid: the menu glyph and items take 48 px targets, and
    // handles take no presses (#265, D6).
    '[class.wj-grid-touch]': 'touchPointer()',
    // Keeps a revealed cell below the sticky header (WCAG 2.4.11).
    '[style.scroll-padding-top.rem]': 'headerHeight()',
    // ... and beside the stuck columns, never under them (#263, D12).
    '[style.scroll-padding-inline-start.rem]': 'columnModel.pinLayout().start',
    '[style.scroll-padding-inline-end.rem]': 'columnModel.pinLayout().end',
    '(scroll)': 'onScroll()',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'focus.onFocusIn($event)',
    '(focusout)': 'focus.onFocusOut($event)',
    // Delegated: pointerenter and pointerleave do not bubble.
    '(pointerover)': 'cellTooltip.onPointerOver($event)',
    '(pointerout)': 'cellTooltip.onPointerOut($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(click)': 'onClick($event)',
    '(contextmenu)': 'menu.onContextMenu($event)',
  },
})
export class WjGrid<T = unknown> {
  // ----- Inputs, models and outputs -----

  /** The declared columns; the display order is `order`. */
  readonly columns = input.required<readonly WjGridColumn<T>[]>();

  /** The rows: an array, or a signal of one. */
  readonly rows = input.required<readonly T[] | Signal<readonly T[]>>();

  /**
   * The identity of a row, stable across updates, so a row keeps its focus and its place when the
   * data is replaced. Without it a row is identified by the object itself.
   */
  readonly rowId = input<(row: T) => string | number>();

  /**
   * The row height. On touch screens prefer `spacious` (3.5 rem, 56 px at a 16 px root), so a
   * row is a comfortable target for a finger.
   */
  readonly density = input<WjGridDensity>('comfortable');

  /** Alternate row backgrounds. */
  readonly striped = input(false, { transform: booleanAttribute });

  /** The rows are being loaded. Shows the `wjGridLoading` slot while there are no rows yet. */
  readonly loading = input(false, { transform: booleanAttribute });

  /** The load failed. Shows the `wjGridError` slot instead of the rows. */
  readonly error = input(false, { transform: booleanAttribute });

  /**
   * The sort, primary key first; two-way (`[(sort)]`). Keys of a column that is not in `columns`
   * or not sortable, and repeated keys, are kept but have no effect. Only a sort made from the
   * header is announced, so setting it (a restored view) is silent.
   */
  readonly sort = model<readonly WjGridSortKey[]>([]);

  /**
   * Widths set by resizing, in rem, by column id; two-way (`[(widths)]`). An entry overrides the
   * column's `width`, `flex`, `minWidth` and `maxWidth` and is shown clamped to the column's
   * bounds; the grid never writes the clamped value back. Entries of hidden or unknown columns,
   * and of columns that are not resizable, are kept and have no effect; a value that is not a
   * finite number above zero is ignored. The grid writes the model once per finished resize; a
   * write by the app is not announced. Wide entries make a narrow grid scroll sideways; when every
   * shown column is resized and they add up to less than the grid, the space left stays empty at
   * the end of the rows.
   */
  readonly widths = model<Readonly<Record<string, number>>>({});

  /**
   * The display order, as column ids; two-way (`[(order)]`). `[]` means the declared order of
   * `columns`. Unknown ids are kept and have no effect; of repeated ids the first wins. A declared
   * column missing from it goes after its nearest declared predecessor that is in it, else before
   * its nearest declared successor that is in it, else at the end; a column removed and declared
   * again finds its old entry, which wins. The grid never writes it on load or when `columns`
   * changes, so with `[]` a change of `columns` applies at once.
   */
  readonly order = model<readonly string[]>([]);

  /**
   * The user's choice of shown and hidden columns, by column id; two-way (`[(visibility)]`).
   * `{}` means each column's declared `visible`. Entries of unknown columns, and of columns that
   * are not `hideable` or always shown, are kept and have no effect. A column's `hideBelow`
   * wins: a column too wide for the grid stays hidden whatever its entry says.
   */
  readonly visibility = model<Readonly<Record<string, boolean>>>({});

  /**
   * The user's pinned columns, by column id; two-way (`[(pinning)]`). `{}` means each column's
   * declared `pinned`; `'none'` unpins a column declared pinned. Read only with `pinColumns`.
   * Entries of unknown columns, and values that are not a side, are kept and have no effect.
   * Pinning never writes `order`, and moves never write `pinning`: a column moves only among the
   * columns of its side. The grid never writes it on load, nor when the pinned columns pause on a
   * narrow grid.
   */
  readonly pinning = model<Readonly<Record<string, WjGridPin>>>({});

  /** The user can move columns. Off by default. */
  readonly reorderColumns = input(false, { transform: booleanAttribute });

  /** The user can pin columns: the grid reads `pinning`. Off by default (declared sides only). */
  readonly pinColumns = input(false, { transform: booleanAttribute });

  /** CSS classes for a row, from the row and its index in the displayed order. */
  readonly rowClass = input<(row: T, index: number) => WjGridClass>();

  /**
   * CSS classes for a cell, from its value, its row and its column. `WjGridCellContext.column`
   * and the `cellClass` column argument are the effective column; identity with the declared
   * column is not guaranteed.
   */
  readonly cellClass = input<(value: unknown, row: T, column: WjGridColumn<T>) => WjGridClass>();

  /**
   * The grid's accessible name. It lands on the element with `role="grid"`; an `aria-label` on
   * `<wj-grid>` does not name the grid.
   */
  readonly ariaLabel = input<string>();

  /** The id of the element that names the grid, as an alternative to `ariaLabel`. */
  readonly ariaLabelledby = input<string>();

  /**
   * Emits the grid's commands once, after the first render (#262 D11): keep the object to open
   * the column chooser from an app's own button.
   */
  readonly apiReady = output<WjGridApi<T>>();

  // ----- Dependencies and queries -----

  private readonly intl = inject(WjGridIntl);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** The open menu's element, to know whether it holds focus when it closes. */
  private readonly menuElement = viewChild(WjGridHeaderMenu, { read: ElementRef });

  /** One tooltip per grid: the full text of a truncated cell or header (§ 4 of the design). */
  private readonly tooltip = viewChild.required<ElementRef<HTMLElement>>('tooltip');

  // ----- State -----

  private readonly scrollTop = signal(0);
  private readonly viewportHeight = signal(0);
  private readonly rootFontSize = signal(16);
  /** The host's border-box width in px, from the resize observer; 0 until measured. */
  private readonly hostWidth = signal(0);

  /**
   * The last pointer pressed on the grid was a finger (#261, § 3). Set by every press, before the
   * next touch starts, as the browser reads `touch-action` when a touch begins.
   */
  protected readonly touchPointer = signal(false);

  /** Per-grid id prefix for the descriptions of sortable and resizable headers. */
  protected readonly gridId = `wj-grid-${nextGridId++}`;

  // ----- Models: the columns and rows as shown -----

  /** The row height in rem. */
  protected readonly rowHeight = computed(() => ROW_HEIGHT[this.density()]);

  /** The only writer of `order`, `visibility`, `pinning` and `widths`. */
  protected readonly columnModel = new ColumnModel<T>(
    {
      columns: this.columns,
      reorderColumns: this.reorderColumns,
      pinColumns: this.pinColumns,
      hostWidth: this.hostWidth,
      rootFontSize: this.rootFontSize,
      intl: this.intl,
    },
    { order: this.order, visibility: this.visibility, pinning: this.pinning, widths: this.widths },
  );

  /** The rows as shown: sorted, keyed, and the range in view. Reads `sort`, never writes it. */
  protected readonly rowModel = new RowModel<T>(
    {
      rows: this.rows,
      rowKey: (row) => this.rowKey(row),
      sort: this.sort,
      columns: this.columns,
      sortableIds: this.columnModel.sortableIds,
      scrollTop: this.scrollTop,
      viewportHeight: this.viewportHeight,
      rowHeight: this.rowHeight,
      rootFontSize: this.rootFontSize,
      intl: this.intl,
    },
    this.gridId,
  );

  // ----- Derived state -----

  // TODO(stage 9): anyMenu, headerHeight, rendered and headers move to GridView.

  /** A header has a menu (D10); hidden columns count, as for sorting and resizing. */
  protected readonly anyMenu = computed(() => this.columns().some((c) => this.menu.hasMenu(c)));

  /**
   * The header row's height in rem: the row height, and at least 48 px when a header has a menu
   * (D10): a column sorts, resizes or hides, or the column chooser is available.
   */
  protected readonly headerHeight = computed(() =>
    this.anyMenu() ? Math.max(this.rowHeight(), HEADER_MIN_HEIGHT) : this.rowHeight(),
  );

  /** What the body shows: the rows, or the slot of the state that replaces them. */
  protected readonly state = computed(() => {
    if (this.error()) {
      return 'error';
    }
    if (this.rowModel.items().length > 0) {
      return 'rows';
    }
    return this.loading() ? 'loading' : 'empty';
  });

  /**
   * The rows to render, in data order: the rows in view, plus the active row when it is outside
   * them, so the element that holds focus is never destroyed by scrolling.
   */
  protected readonly rendered = computed(() => {
    const { first, end } = this.rowModel.range();
    const items = this.rowModel.items();
    const height = this.rowHeight();
    const entry = (index: number): RenderedRow<T> => ({
      row: items[index],
      index,
      offset: index * height,
    });
    const activeIndex = (this.focus.active()?.row ?? 0) - 1;
    const isDataRow = activeIndex >= 0 && activeIndex < items.length;
    const rows: RenderedRow<T>[] = [];
    if (isDataRow && activeIndex < first) {
      rows.push(entry(activeIndex));
    }
    for (let index = first; index < end; index++) {
      rows.push(entry(index));
    }
    if (isDataRow && activeIndex >= end) {
      rows.push(entry(activeIndex));
    }
    return rows;
  });

  /**
   * What each shown header binds besides its column, computed once per change rather than once
   * per binding: whether it has a menu, its alignment, its sort indicator, `aria-sort` and
   * `aria-describedby`.
   */
  protected readonly headers = computed(() => {
    const sort = this.rowModel.sortState();
    const several = this.rowModel.sortKeys().length > 1;
    return new Map<string, HeaderView>(
      this.columnModel.resolved().map((column) => {
        const state = sort.get(column.id);
        const menu = this.menu.hasMenu(column.source);
        // The shared hints, and the sort position of a secondary key.
        const ids = [
          column.source.sortable ? `${this.gridId}-sort-hint` : null,
          column.source.resizable ? `${this.gridId}-resize-hint` : null,
          menu ? `${this.gridId}-menu-hint` : null,
          (state?.position ?? 0) > 1 ? `${this.gridId}-sort-${column.id}` : null,
        ].filter((id) => id !== null);
        return [
          column.id,
          {
            menu,
            justify: justifyOf(column.align),
            // Only the primary key's (WAI-ARIA: one header at a time).
            ariaSort:
              column.source.sortable && state?.position === 1
                ? state.direction === 'asc'
                  ? 'ascending'
                  : 'descending'
                : null,
            describedBy: ids.length > 0 ? ids.join(' ') : null,
            sort: state?.direction ?? 'none',
            sortPosition: several ? (state?.position ?? null) : null,
          },
        ];
      }),
    );
  });

  /** The texts in use, for the template and the column chooser. */
  protected readonly texts = this.intl.texts;

  // ----- Plain fields: not signals, as they never change or nothing renders from them -----

  /** What `apiReady` emits (D11); calls after destroy do nothing. */
  private readonly api: WjGridApi<T> = {
    openColumnChooser: () => {
      if (!this.destroyed) {
        const element = this.host.ownerDocument.activeElement;
        this.chooser.openChooser({ element: element instanceof HTMLElement ? element : null });
      }
    },
  };

  private destroyed = false;

  // ----- Features: their own state and handlers; they reach the grid through the context -----

  private readonly context = WjGrid.contextOf(this);

  protected readonly announcer = new GridAnnouncer();
  private readonly gate = new ClickGate();
  /** Empty until the constructor registers the three owners built below. */
  private readonly gestures = new GestureList(this.injector);
  protected readonly focus = new GridFocus(this.context);
  private readonly sorting = new GridSorting<T>(this.sort, {
    resolved: this.columnModel.resolved,
    sortableIds: this.columnModel.sortableIds,
    headerOf: (columnId) => this.columnModel.headerOf(columnId),
    sortKeys: this.rowModel.sortKeys,
    sortState: this.rowModel.sortState,
    intl: this.intl,
    announcer: this.announcer,
    active: this.focus.active,
  });
  protected readonly cellTooltip = new CellTooltip(this.context);
  protected readonly resizing = new ColumnResizing(this.context);
  private readonly moving = new MoveMode(this.context);
  protected readonly drag = new ColumnDrag(this.context);
  private readonly pinningFeature = new ColumnPinning(this.context);
  protected readonly chooser = new ColumnChooserState(this.context);
  /** The menu's contributors, in menu order: sort, width, pin, then Move, Hide and Columns…. */
  protected readonly menu = new HeaderMenuState(this.context, [
    this.sorting,
    this.resizing,
    this.pinningFeature,
    this.moving,
    this.chooser,
  ]);
  private readonly router = new KeyRouter({
    ownCell: (target) => this.ownCell(target),
    gestures: this.gestures,
    focus: this.focus,
    headerMenu: this.menu,
    resizing: this.resizing,
    sorting: this.sorting,
  });

  constructor() {
    this.gestures.register([this.resizing, this.drag, this.moving]);

    afterNextRender(() => {
      this.apiReady.emit(this.api);
      this.measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (entry.target === this.host) {
              // The border box, fractional and untouched by transforms: the grid's own
              // scrollbar coming or going must not cross a `hideBelow`.
              this.hostWidth.set(entry.borderBoxSize[0]?.inlineSize ?? this.host.offsetWidth);
            }
          }
          // A column drag is cancelled; a width drag needs no new measure (§ 4.1, § 9).
          if (this.gestures.current()?.onHostResize() ?? true) {
            this.measure();
          }
        });
        observer.observe(this.host);
        // The header row is sized in rem: it also resizes when the root font size changes.
        const header = this.host.querySelector('.header');
        if (header) {
          observer.observe(header);
        }
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
      this.focus.observeWidgets();
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.cellTooltip.hideTooltip();
      this.announcer.cancel();
      this.gestures.endGesture('cancel');
    });

    // A gesture whose column left the shown columns (removed, or hidden by `hideBelow`) ends
    // silently; columns replaced with the same ids leave it running (§ 4.4).
    effect(() => {
      const ids = new Set(this.columnModel.resolved().map((c) => c.id));
      untracked(() => {
        const owner = this.gestures.current();
        if (owner) {
          const id = owner.columnId();
          if (id !== null && !ids.has(id)) {
            this.gestures.endGesture('cancel');
          }
          return;
        }
        // Not expected: every path that releases a dragged press finishes it in the same step.
        const draft = this.columnModel.draft();
        if (draft && !ids.has(draft.columnId)) {
          this.resizing.finishResize();
        }
      });
    });

    // The open menu closes when its column is no longer shown (focus falls to the active cell)
    // or has no items left (to the header); rows, sort, widths and language leave it open (§ 5).
    effect(() => {
      const ids = new Set(this.columnModel.resolved().map((c) => c.id));
      const empty = this.menu.menuItemsOf().every((items) => items.length === 0);
      untracked(() => {
        const id = this.menu.menuColumn();
        if (id !== null && (!ids.has(id) || empty)) {
          this.menu.closeMenu(true);
        }
      });
    });

    afterRenderEffect(() => {
      // Runs again when the rows, the columns or the state change the DOM under the active cell.
      this.columnModel.resolved();
      this.rendered();
      this.state();
      // Reads the active cell too.
      this.focus.sync();
    });

    if (isDevMode()) {
      warnInDevMode({
        columns: this.columns,
        order: this.order,
        widths: this.widths,
        ariaLabel: this.ariaLabel,
        ariaLabelledby: this.ariaLabelledby,
        keys: this.rowModel.keys,
        resolved: this.columnModel.resolved,
        alwaysShown: this.columnModel.alwaysShown,
      });
    }
  }

  protected onScroll(): void {
    this.scrollTop.set(this.host.scrollTop);
    this.viewportHeight.set(this.host.clientHeight);
    this.cellTooltip.onScroll();
  }

  /** Reads the scroll position, the size of the box that scrolls and the root font size. */
  private measure(): void {
    this.onScroll();
    this.rootFontSize.set(
      Number.parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize) || 16,
    );
  }

  protected rowKey(row: T): unknown {
    return this.rowId()?.(row) ?? row;
  }

  protected classOfRow(row: T, index: number): WjGridClass {
    return this.rowClass()?.(row, index);
  }

  protected classOfCell(column: WjGridResolvedColumn<T>, row: T): WjGridClass {
    return this.cellClass()?.(column.value(row), row, column.source);
  }

  /** 0 for the active cell, -1 for the others; no Tab stop while loading or failed. */
  protected tabIndexOf(row: number, col: number): number {
    const active = this.focus.active();
    const state = this.state();
    if (!active || state === 'error' || state === 'loading') {
      return -1;
    }
    return active.row === row && active.col === col ? 0 : -1;
  }

  protected onKeydown(event: KeyboardEvent): void {
    this.router.route(event);
  }

  protected onPointerDown(event: PointerEvent): void {
    this.touchPointer.set(event.pointerType === 'touch');
    this.gate.clear();
    const cell = this.ownCell(event.target);
    this.gate.press(cell);
    if (cell && this.drag.startColumnPress(event, cell)) {
      return;
    }
    const owner = this.gestures.current();
    if (!owner) {
      return;
    }
    // Resize mode places the edge or confirms. After the confirm, which clears it: the click
    // that follows a press that placed something must not sort.
    if (owner.onPointerDownElsewhere(event)) {
      this.gate.swallowNext();
    } else {
      this.gate.clear();
    }
  }

  /**
   * A click on a sortable header sorts (Shift adds a key), when the press started on that same
   * header and not on a part marked `data-wj-grid-no-sort` (a resize handle, a menu glyph). A
   * click with no press before it, as a screen reader sends, sorts too.
   */
  protected onClick(event: MouseEvent): void {
    const cell = this.ownCell(event.target);
    const { swallowed, pressed } = this.gate.consume();
    if (swallowed) {
      return;
    }
    if (this.moving.moveMode) {
      this.moving.onMoveClick(event, cell, pressed);
      return;
    }
    if (!cell || cell.dataset['row'] !== '0' || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (
      (pressed && pressed !== cell) ||
      (event.target as Element).closest('[data-wj-grid-no-sort]')
    ) {
      return;
    }
    const column = this.columnModel.resolved()[Number(cell.dataset['col'])];
    if (column?.source.sortable) {
      this.sorting.sortFromHeader(column.id, event.shiftKey);
    }
  }

  private headerCellOf(columnId: string): HTMLElement | null {
    const index = this.columnModel.resolved().findIndex((c) => c.id === columnId);
    return index < 0 ? null : this.cellAt(0, index);
  }

  protected isRtl(): boolean {
    return getComputedStyle(this.host).direction === 'rtl';
  }

  private activeAt({ row, col }: GridPosition): ActiveCell {
    return {
      row,
      col,
      rowKey: row > 0 ? this.rowModel.keys()[row - 1] : null,
      columnId: this.columnModel.resolved()[col].id,
      mode: 'navigation',
    };
  }

  /** The cell of this grid that contains `target`, ignoring the cells of a nested grid. */
  private ownCell(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const cell = target.closest<HTMLElement>('[data-wj-grid-cell]');
    return cell && cell.closest('wj-grid') === this.host ? cell : null;
  }

  private cellAt(row: number, col: number): HTMLElement | null {
    const cells = this.host.querySelectorAll<HTMLElement>(
      `[data-wj-grid-cell][data-row="${row}"][data-col="${col}"]`,
    );
    return Array.from(cells).find((cell) => cell.closest('wj-grid') === this.host) ?? null;
  }

  /**
   * The context the features share. Static so it can read private members without aliasing
   * `this`; features are getters, as they are created after the context.
   */
  private static contextOf<U>(grid: WjGrid<U>): GridContext<U> {
    return {
      host: grid.host,
      injector: grid.injector,
      intl: grid.intl,
      columns: grid.columns,
      reorderColumns: grid.reorderColumns,
      pinColumns: grid.pinColumns,
      columnModel: grid.columnModel,
      rowModel: grid.rowModel,
      rootFontSize: grid.rootFontSize,
      scrollTop: grid.scrollTop,
      viewportHeight: grid.viewportHeight,
      rowKeys: grid.rowModel.keys,
      state: grid.state,
      // TODO(stage 9): ViewMetrics.pageRows.
      pageRows: () =>
        pageRows(
          grid.viewportHeight(),
          grid.headerHeight() * grid.rootFontSize(),
          grid.rowHeight() * grid.rootFontSize(),
        ),
      tooltip: grid.tooltip,
      menuElement: grid.menuElement,
      get gate() {
        return grid.gate;
      },
      get gestures() {
        return grid.gestures;
      },
      activeAt: (position) => grid.activeAt(position),
      cellAt: (row, col) => grid.cellAt(row, col),
      headerCellOf: (columnId) => grid.headerCellOf(columnId),
      ownCell: (target) => grid.ownCell(target),
      isRtl: () => grid.isRtl(),
      endGesture: (how) => grid.gestures.endGesture(how),
      get announcer() {
        return grid.announcer;
      },
      get focus() {
        return grid.focus;
      },
      get sorting() {
        return grid.sorting;
      },
      get cellTooltip() {
        return grid.cellTooltip;
      },
      get resizing() {
        return grid.resizing;
      },
      get moving() {
        return grid.moving;
      },
      get drag() {
        return grid.drag;
      },
      get menu() {
        return grid.menu;
      },
      get menuStatus() {
        return grid.menu;
      },
      get chooser() {
        return grid.chooser;
      },
    };
  }
}
