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
  isSignal,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ActiveCell,
  GridPosition,
  RESERVED,
  nextCell,
  pageRows,
  recoverFocus,
} from '../core/logic/grid-navigation';
import { parkWidgets, reparkWidgets, unparkWidgets, widgetsOf } from '../core/logic/grid-widgets';
import { duplicateIds, effectiveOrder, move } from '../core/logic/column-order';
import { chosenSides, pinGroups, pinLayout, samePinLayout } from '../core/logic/pin-layout';
import {
  DEFAULT_MIN_WIDTH,
  WjGridResolvedColumn,
  resolveColumn,
} from '../core/logic/resolve-column';
import { SortColumn, sortColumn, sortRows } from '../core/logic/sort-rows';
import { visibleRange } from '../core/logic/visible-range';
import { WjGridAlign, WjGridColumn, WjGridPin } from '../core/model/wj-grid-column';
import { WjGridIntl } from '../core/i18n/wj-grid-intl';
import {
  WjGridSortCommand,
  WjGridSortDirection,
  WjGridSortKey,
  applySortAction,
  applySortCommand,
  effectiveKeys,
} from '../core/model/wj-grid-sort';
import { WjGridHeaderMenu } from '../features/header-menu/wj-grid-header-menu';
import { WjGridColumnChooser } from '../features/column-chooser/wj-grid-column-chooser';
import { WjGridApi } from '../core/model/wj-grid-api';
import { Gesture, IDLE } from '../core/contracts/gesture';
import { canHide } from '../core/logic/can-hide';
import { pointerWidth, usableWidth } from '../core/logic/resize-width';
import { GridContext } from './grid-context';
import { GridAnnouncer } from '../core/services/grid-announcer';
import { CellTooltip } from '../features/tooltip/cell-tooltip';
import { ColumnResizing } from '../features/resizing/column-resizing';
import { MoveMode } from '../features/reordering/move-mode';
import { ColumnDrag } from '../features/reordering/column-drag';
import { HeaderMenuState } from '../features/header-menu/header-menu-state';
import { ColumnChooserState } from '../features/column-chooser/column-chooser-state';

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

/** Joins the ids of hidden columns; a character no id is expected to contain. */
const HIDDEN_SEPARATOR = '\u0000';

/**
 * The least height of the header row when a column sorts or resizes, in rem: 48 px of cell at a
 * 16 px root, plus the row's 1 px bottom border, which sits inside its height (#260, D7).
 */
const HEADER_MIN_HEIGHT = 3.0625;

/** Per-grid ids for the elements that describe sortable and resizable headers. */
let nextGridId = 0;

/** The CSS sizing of a shown column, as its header and body cells bind it. */
interface ColumnLayout {
  readonly flex: string;
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
}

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

/** Two layouts by value, so a write that changes no shown width leaves the cells alone. */
function sameLayout(a: Map<string, ColumnLayout>, b: Map<string, ColumnLayout>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || x.flex !== y.flex || x.minWidth !== y.minWidth || x.maxWidth !== y.maxWidth) {
      return false;
    }
  }
  return true;
}

/**
 * A key that opens a header's menu (#265, § 3): Alt+ArrowDown (Option on macOS), Shift+F10 or the
 * ContextMenu key, with no other modifier.
 */
function isMenuKey(event: KeyboardEvent): boolean {
  const { altKey: alt, ctrlKey: ctrl, metaKey: meta, shiftKey: shift } = event;
  if (ctrl || meta) {
    return false;
  }
  return (
    (alt && !shift && event.key === 'ArrowDown') ||
    (shift && !alt && event.key === 'F10') ||
    (!alt && !shift && event.key === 'ContextMenu')
  );
}

/** The effective keys as one string, to compare two sorts by value. */
function sortSignature(keys: readonly WjGridSortKey[]): string {
  return keys.map((k) => `${k.columnId}:${k.direction}`).join(HIDDEN_SEPARATOR);
}

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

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
    '[class.wj-grid-dragging]': 'resizing.draft()?.inMode === false',
    '[class.wj-grid-moving-column]': 'drag.columnDrag() !== null',
    // A finger was the last pointer on the grid: the menu glyph and items take 48 px targets, and
    // handles take no presses (#265, D6).
    '[class.wj-grid-touch]': 'touchPointer()',
    // Keeps a revealed cell below the sticky header (WCAG 2.4.11).
    '[style.scroll-padding-top.rem]': 'headerHeight()',
    // ... and beside the stuck columns, never under them (#263, D12).
    '[style.scroll-padding-inline-start.rem]': 'pinLayout().start',
    '[style.scroll-padding-inline-end.rem]': 'pinLayout().end',
    '(scroll)': 'onScroll()',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'onFocusIn($event)',
    '(focusout)': 'onFocusOut($event)',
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
   * The gesture under way (D15). A press is mutated in place while it lasts, so identity tells
   * whether a callback still belongs to it.
   */
  private readonly gesture = signal<Gesture>(IDLE);

  /**
   * The last pointer pressed on the grid was a finger (#261, § 3). Set by every press, before the
   * next touch starts, as the browser reads `touch-action` when a touch begins.
   */
  protected readonly touchPointer = signal(false);

  /**
   * The active cell: the single Tab stop. Recovered in the same computation as the data, so the
   * template never reads a stale position.
   */
  protected readonly active = linkedSignal<
    { keys: readonly unknown[]; ids: readonly string[] },
    ActiveCell | null
  >({
    source: () => ({ keys: this.keys(), ids: this.resolved().map((c) => c.id) }),
    computation: (source, previous) =>
      recoverFocus(previous?.value ?? null, source.keys, source.ids, this.moved),
  });

  // ----- Derived state -----

  /** The grid's width in rem; unbounded until measured, so the first paint hides nothing. */
  private readonly widthRem = computed(() => {
    const width = this.hostWidth();
    return width > 0 ? width / this.rootFontSize() : Infinity;
  });

  /** The column that never hides: the row header, else the first declared column. */
  private readonly alwaysShown = computed(() => {
    const columns = this.columns();
    return (columns.find((c) => c.rowHeader) ?? columns[0])?.id;
  });

  /** The column chooser has something to offer: a column the user can hide, or moves (D10). */
  private readonly chooserAvailable = computed(
    () => this.reorderColumns() || this.columns().some((c) => canHide(c, this.alwaysShown())),
  );

  /**
   * The ids of the hidden columns, as one string: equal by value, so a resize that crosses no
   * `hideBelow` stops here and nothing downstream runs again.
   */
  private readonly hiddenIds = computed(() => {
    const width = this.widthRem();
    const keep = this.alwaysShown();
    const visibility = this.visibility();
    return this.columns()
      .filter(
        (c) =>
          c.id !== keep &&
          (width < (c.hideBelow ?? 0) ||
            (c.hideable && (visibility[c.id] ?? c.visible ?? true) === false)),
      )
      .map((c) => c.id)
      .join(HIDDEN_SEPARATOR);
  });

  /** The ids of every declared column and every unknown id of `order`, in their saved order. */
  private readonly effectiveIds = computed(() =>
    effectiveOrder(
      this.columns().map((c) => c.id),
      this.order(),
    ),
  );

  /** The column in move mode, outlined in the header; null outside the mode. */
  protected readonly movingId = computed(() => {
    const gesture = this.gesture();
    return gesture.kind === 'move-mode' ? gesture.columnId : null;
  });

  /** The order shown: the effective one, with the pending move of move mode applied (D8). */
  private readonly displayOrder = computed(() => {
    const gesture = this.gesture();
    const ids = this.effectiveIds();
    return gesture.kind === 'move-mode' && gesture.target
      ? move(ids, gesture.columnId, gesture.target.anchorId, gesture.target.side)
      : ids;
  });

  /**
   * The side each declared column is pinned to (#263, D1, D2). It does not read the width, so a
   * resize does not regroup.
   */
  private readonly chosenSides = computed(() =>
    chosenSides(this.columns(), this.pinning(), this.pinColumns()),
  );

  /** The columns shown at the grid's current width, in display order, grouped by side (D3). */
  private readonly shownColumns = computed(() => {
    const ids = this.hiddenIds();
    const hidden = new Set(ids ? ids.split(HIDDEN_SEPARATOR) : []);
    const byId = new Map(this.columns().map((c) => [c.id, c]));
    return pinGroups(this.displayOrder(), this.chosenSides()).flatMap((id) => {
      const column = byId.get(id);
      return column && !hidden.has(id) ? [column] : [];
    });
  });

  protected readonly resolved = computed(() =>
    this.shownColumns().map((column) =>
      resolveColumn(column, this.intl.locale(), this.intl.texts()),
    ),
  );

  /** The rows in input order. */
  private readonly source = computed(() => {
    const rows = this.rows();
    return isSignal(rows) ? rows() : rows;
  });

  /** The ids of the sortable columns, shown or hidden. */
  private readonly sortableIds = computed(
    () =>
      new Set(
        this.columns()
          .filter((c) => c.sortable)
          .map((c) => c.id),
      ),
  );

  /**
   * The keys that take effect, compared by value: a new but equal `sort`, or a key without effect
   * added, does not re-sort (docs/designs/wj-grid-260-sorting.md, § 2).
   */
  protected readonly sortKeys = computed(
    () => {
      const sortable = this.sortableIds();
      return effectiveKeys(this.sort(), (id) => sortable.has(id));
    },
    { equal: (a, b) => sortSignature(a) === sortSignature(b) },
  );

  /** One collator per locale: text columns sort as the reader's language does. */
  private readonly compareText = computed(
    () => new Intl.Collator(this.intl.locale(), { numeric: true, sensitivity: 'base' }).compare,
  );

  /**
   * How every sortable column sorts, hidden ones included; never read from `resolved`, so a
   * resize across a `hideBelow` does not re-sort.
   */
  private readonly sortColumns = computed(() => {
    const locale = this.intl.locale();
    const texts = this.intl.texts();
    const compareText = this.compareText();
    const map = new Map<string, SortColumn<T>>();
    for (const column of this.columns()) {
      if (column.sortable) {
        const resolved = resolveColumn(column, locale, texts);
        map.set(column.id, sortColumn(column, resolved.value, resolved.text, compareText));
      }
    }
    return map;
  });

  /** The rows in displayed order: sorted by the effective keys, else the input itself. */
  protected readonly items = computed(() => {
    const rows = this.source();
    const keys = this.sortKeys();
    if (keys.length === 0) {
      return rows;
    }
    const columns = this.sortColumns();
    return sortRows(
      rows,
      keys.map((key) => ({ column: columns.get(key.columnId)!, direction: key.direction })),
    );
  });

  private readonly keys = computed(() => this.items().map((row) => this.rowKey(row)));

  /** The sort as the header shows it: each sorted column's direction and position (1-based). */
  protected readonly sortState = computed(
    () =>
      new Map(
        this.sortKeys().map((key, i) => [
          key.columnId,
          { direction: key.direction, position: i + 1 },
        ]),
      ),
  );

  /** A column sorts: the header is tall enough for a finger (#260 D7); hidden columns count too. */
  protected readonly anySortable = computed(() => this.sortableIds().size > 0);

  /** A column resizes: the header is tall enough for a finger too (#261, § 6); hidden ones count. */
  protected readonly anyResizable = computed(() => this.columns().some((c) => c.resizable));

  /** A header has a menu (D10); hidden columns count, as for sorting and resizing. */
  protected readonly anyMenu = computed(() =>
    this.columns().some((c) => this.menu.columnHasMenu(c)),
  );

  /** The row height in rem. */
  protected readonly rowHeight = computed(() => ROW_HEIGHT[this.density()]);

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
    if (this.items().length > 0) {
      return 'rows';
    }
    return this.loading() ? 'loading' : 'empty';
  });

  // Equal by value, so a scroll that does not change the rows leaves the rendered cells alone.
  private readonly range = computed(
    () =>
      visibleRange(
        this.scrollTop(),
        this.viewportHeight(),
        this.rowHeight() * this.rootFontSize(),
        this.items().length,
        OVERSCAN,
      ),
    { equal: (a, b) => a.first === b.first && a.end === b.end },
  );

  /**
   * The rows to render, in data order: the rows in view, plus the active row when it is outside
   * them, so the element that holds focus is never destroyed by scrolling.
   */
  protected readonly rendered = computed(() => {
    const { first, end } = this.range();
    const items = this.items();
    const height = this.rowHeight();
    const entry = (index: number): RenderedRow<T> => ({
      row: items[index],
      index,
      offset: index * height,
    });
    const activeIndex = (this.active()?.row ?? 0) - 1;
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
   * The CSS sizing of each shown column: its own, or fixed at its draft or `widths` entry. The
   * cells read it instead of the resolved column, and nothing upstream reads it, so a width
   * change neither resolves nor sorts again (Goal 3).
   */
  protected readonly layout = computed(
    () => {
      const stuck = this.pinLayout().side;
      return new Map<string, ColumnLayout>(
        this.resolved().map((column) => {
          // A stuck column is fixed, so the sticky insets are sums in rem (#263, D4).
          const width = stuck.has(column.id)
            ? this.pinnedWidth(column)
            : this.resizing.resizedWidth(column);
          return [
            column.id,
            width === null
              ? { flex: column.flex, minWidth: column.minWidth, maxWidth: column.maxWidth }
              : { flex: `0 0 ${width}rem`, minWidth: null, maxWidth: null },
          ];
        }),
      );
    },
    { equal: sameLayout },
  );

  /**
   * Where each shown column sticks at the grid's current width (#263, § 4, D5): its side, its
   * inset and the inner edges, by value, so a resize that moves nothing stuck stops here.
   */
  protected readonly pinLayout = computed(
    () =>
      pinLayout(
        this.resolved().map((c) => ({ id: c.id, width: this.pinnedWidth(c) })),
        this.chosenSides(),
        this.widthRem(),
      ),
    { equal: samePinLayout },
  );

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  protected readonly tableMinWidth = computed(() =>
    this.resolved().reduce((sum, c) => sum + this.pinnedWidth(c), 0),
  );

  /**
   * What each shown header binds besides its column, computed once per change rather than once
   * per binding: whether it has a menu, its alignment, its sort indicator, `aria-sort` and
   * `aria-describedby`.
   */
  protected readonly headers = computed(() => {
    const sort = this.sortState();
    const several = this.sortKeys().length > 1;
    return new Map<string, HeaderView>(
      this.resolved().map((column) => {
        const state = sort.get(column.id);
        const menu = this.menu.hasMenu(column);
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

  /** The secondary sort keys, for their descriptions. */
  protected readonly secondaryKeys = computed(() => {
    const texts = this.intl.texts();
    return this.sortKeys()
      .slice(1)
      .map((key, i) => ({
        id: `${this.gridId}-sort-${key.columnId}`,
        text: texts.sortKey(
          i + 2,
          key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
        ),
      }));
  });

  /** The texts in use, for the template and the column chooser. */
  protected readonly texts = this.intl.texts;

  // ----- Plain fields: not signals, as they never change or nothing renders from them -----

  /** Per-grid id prefix for the descriptions of sortable and resizable headers. */
  protected readonly gridId = `wj-grid-${nextGridId++}`;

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

  /** The user has moved or focused a cell (keys, click, Tab entry). */
  private moved = false;

  /** The grid holds DOM focus, or held it when its focused element was removed. */
  private hasFocus = false;

  /** How the effect must reveal the active cell after a key moved it. */
  private revealPending: 'top' | 'nearest' | null = null;

  /** The cell whose widgets are back in the Tab order (interaction mode). */
  private openCell: HTMLElement | null = null;

  /** The element in a cell that last received focus, to restore it after a re-sort. */
  private lastFocused: HTMLElement | null = null;

  /** The cell a press started on, so a drag that ends on a header does not sort it (#260, § 4). */
  private pressedCell: HTMLElement | null = null;

  /** The press placed an edge in resize mode, or dragged a column: its click does not sort. */
  private placeClick = false;

  // ----- Features: their own state and handlers; they reach the grid through the context -----

  private readonly context = WjGrid.contextOf(this);

  protected readonly announcer = new GridAnnouncer();
  protected readonly cellTooltip = new CellTooltip(this.context);
  protected readonly resizing = new ColumnResizing(this.context);
  private readonly moving = new MoveMode(this.context);
  protected readonly drag = new ColumnDrag(this.context);
  protected readonly menu = new HeaderMenuState(this.context);
  protected readonly chooser = new ColumnChooserState(this.context);

  constructor() {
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
          // The header boundaries of a column drag no longer hold (§ 9).
          if (this.drag.movePress?.dragging) {
            this.drag.cancelColumnDrag();
          }
          // A drag resizes the header row on every frame; nothing needs a new measure then.
          if (!this.resizing.pressed?.dragging) {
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
      // Widgets in cells leave the Tab order as soon as they are in the DOM: with new rows, and
      // with content a cell template renders later (@if, @defer, async data).
      parkWidgets(this.host);
      const widgets = new MutationObserver(() => parkWidgets(this.host));
      widgets.observe(this.host, { childList: true, subtree: true });
      this.destroyRef.onDestroy(() => widgets.disconnect());
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.cellTooltip.hideTooltip();
      this.announcer.cancel();
      this.endGesture('cancel');
    });

    // A gesture whose column left the shown columns (removed, or hidden by `hideBelow`) ends
    // silently; columns replaced with the same ids leave it running (§ 4.4).
    effect(() => {
      const ids = new Set(this.resolved().map((c) => c.id));
      untracked(() => {
        const gesture = this.gesture();
        if (gesture.kind !== 'idle' && !ids.has(gesture.columnId)) {
          this.endGesture('cancel');
        }
      });
    });

    // The open menu closes when its column is no longer shown (focus falls to the active cell)
    // or has no items left (to the header); rows, sort, widths and language leave it open (§ 5).
    effect(() => {
      const ids = new Set(this.resolved().map((c) => c.id));
      const empty = this.menu.menuItemsOf().length === 0;
      untracked(() => {
        const id = this.menu.menuColumn();
        if (id !== null && (!ids.has(id) || empty)) {
          this.menu.closeMenu(true);
        }
      });
    });

    afterRenderEffect(() => {
      // Runs again when the rows, the columns or the state change the DOM under the active cell.
      this.resolved();
      this.rendered();
      this.state();
      this.syncFocus(this.active());
    });

    if (isDevMode()) {
      this.warnInDevMode();
    }
  }

  protected onScroll(): void {
    this.scrollTop.set(this.host.scrollTop);
    this.viewportHeight.set(this.host.clientHeight);
    this.cellTooltip.onScroll();
  }

  /**
   * Ends the gesture under way, the one exit every caller shares (ADR-0007): `commit` keeps what
   * it shows, as a release or a confirm would, and announces as they do; `cancel` drops it
   * without a word, a pending step announcement included (§ 6). Neither enters resize mode nor
   * sorts. Idle does nothing.
   */
  private endGesture(how: 'commit' | 'cancel'): void {
    const gesture = this.gesture();
    switch (gesture.kind) {
      case 'resize-press':
        this.resizing.release();
        if (how === 'cancel') {
          this.resizing.finishResize();
        } else if (gesture.dragging) {
          const width = this.resizing.widthAt(gesture.columnId, gesture.lastX) ?? gesture.original;
          this.resizing.commit(gesture.columnId, gesture.original, width);
        }
        break;
      case 'resize-mode':
        if (how === 'commit') {
          this.resizing.confirmResize();
        } else {
          this.resizing.finishResize();
        }
        break;
      case 'move-press': {
        const target =
          how === 'commit' && gesture.dragging ? this.drag.dropAt(gesture, gesture.lastX) : null;
        this.drag.endColumnPress();
        if (target) {
          this.drag.dropColumn(gesture.columnId, target);
        }
        break;
      }
      case 'move-mode':
        if (how === 'commit') {
          this.moving.confirmMove();
        } else {
          this.announcer.cancel();
          this.gesture.set(IDLE);
        }
        break;
      case 'idle':
        break;
    }
  }

  /** Reads the scroll position, the size of the box that scrolls and the root font size. */
  private measure(): void {
    this.onScroll();
    this.rootFontSize.set(
      parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize) || 16,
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
    const active = this.active();
    const state = this.state();
    if (!active || state === 'error' || state === 'loading') {
      return -1;
    }
    return active.row === row && active.col === col ? 0 : -1;
  }

  protected onKeydown(event: KeyboardEvent): void {
    const active = this.active();
    const cell = this.ownCell(event.target);
    // A key the content handled with preventDefault() is never taken, in either mode.
    if (!active || !cell || event.defaultPrevented || event.isComposing) {
      return;
    }
    if (this.resizing.pressed) {
      // A pointer is down on a handle: Escape cancels a drag, every other key waits (§ 4.1).
      event.preventDefault();
      if (event.key === 'Escape') {
        const press = this.resizing.pressed;
        this.resizing.release();
        if (press.dragging) {
          this.announcer.announce(
            this.intl
              .texts()
              .widthCancelled(this.headerOf(press.columnId), this.resizing.share(press.original)),
          );
          this.resizing.finishResize();
        }
      }
      return;
    }
    const columnPress = this.drag.movePress;
    if (columnPress) {
      // A mouse is down on a header: Escape ends the press or cancels its drag, every other key
      // waits (§ 9).
      event.preventDefault();
      if (event.key === 'Escape') {
        if (columnPress.dragging) {
          this.drag.cancelColumnDrag();
        } else {
          this.drag.endColumnPress();
        }
        // The press was given up: its click does not sort.
        this.placeClick = true;
      }
      return;
    }
    if (this.resizing.resizeMode) {
      this.resizing.onResizeKey(event);
      return;
    }
    if (this.moving.moveMode) {
      this.moving.onMoveKey(event);
      return;
    }
    if (active.mode === 'interaction') {
      this.onInteractionKey(event, cell);
      return;
    }
    // In navigation mode a key typed into a widget inside the cell stays with the widget.
    if (event.target !== cell) {
      return;
    }
    const noCommand = !event.ctrlKey && !event.metaKey && !event.altKey;
    const header = active.row === 0 ? this.resolved()[active.col] : undefined;
    // Alt+ArrowDown, Shift+F10 or ContextMenu on a header with a menu opens it (#265, § 3).
    if (header && this.menu.hasMenu(header) && isMenuKey(event)) {
      event.preventDefault();
      if (!event.repeat) {
        this.menu.openMenu(header.id);
      }
      return;
    }
    // Ctrl+Enter (Cmd+Enter) on a resizable header enters resize mode (#261, § 4.3).
    if (
      header?.source.resizable &&
      event.key === 'Enter' &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      !event.repeat
    ) {
      event.preventDefault();
      this.resizing.enterResizeMode(header, this.resizing.currentWidth(header), true);
      return;
    }
    // Enter on a sortable header sorts, from the active cell (it may be ahead of DOM focus);
    // Shift adds a key. A held Enter sorts once (#260, § 4).
    if (noCommand && event.key === 'Enter' && header?.source.sortable) {
      event.preventDefault();
      if (!event.repeat) {
        this.sortFromHeader(header.id, event.shiftKey);
      }
      return;
    }
    const plain = noCommand && !event.shiftKey;
    if (plain && (event.key === 'Enter' || event.key === 'F2')) {
      // Into the active cell's widgets (it may be ahead of DOM focus when keys come fast); a
      // cell without any ignores the key.
      const target = this.cellAt(active.row, active.col) ?? cell;
      const widgets = widgetsOf(target);
      if (widgets.length > 0) {
        event.preventDefault();
        this.openCellAt(target);
        widgets[0].focus();
      }
      return;
    }
    const rows = this.state() === 'rows';
    const rowPx = this.rowHeight() * this.rootFontSize();
    const result = nextCell(
      // From the active cell, not the focused element: keys pressed faster than the grid renders
      // (key repeat) each move on from the previous one. Without rows, focus is on the header.
      { row: rows ? active.row : 0, col: active.col },
      event.key,
      { ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey, alt: event.altKey },
      {
        rowCount: rows ? this.items().length : 0,
        colCount: this.resolved().length,
        pageRows: pageRows(this.viewportHeight(), this.headerHeight() * this.rootFontSize(), rowPx),
        rtl: this.isRtl(),
      },
    );
    if (result === null) {
      return;
    }
    event.preventDefault();
    if (result === RESERVED) {
      return;
    }
    this.moved = true;
    const ctrlHome = event.key === 'Home' && (event.ctrlKey || event.metaKey);
    this.revealPending = ctrlHome ? 'top' : 'nearest';
    // Always a new object, so the effect runs and reveals the cell even when it did not move.
    this.active.set(this.activeAt(result));
  }

  protected onPointerDown(event: PointerEvent): void {
    this.touchPointer.set(event.pointerType === 'touch');
    this.placeClick = false;
    const cell = this.ownCell(event.target);
    this.pressedCell = cell;
    if (cell && this.drag.startColumnPress(event, cell)) {
      return;
    }
    const mode = this.resizing.resizeMode;
    if (!mode || (event.target as Element).closest('.resize-handle')) {
      // A press on a handle is the handle's own (onHandlePointerDown).
      return;
    }
    // In resize mode a primary press in the header row places the edge there and confirms; any
    // other press confirms (§ 4.1).
    let placed = false;
    if (cell?.dataset['row'] === '0' && event.button === 0 && event.isPrimary) {
      const column = this.resolved().find((c) => c.id === mode.columnId);
      const header = this.headerCellOf(mode.columnId);
      if (column && header) {
        this.resizing.draft.set({
          columnId: column.id,
          width: pointerWidth(
            event.clientX,
            header.getBoundingClientRect(),
            this.isRtl(),
            this.rootFontSize(),
            column.bounds,
          ),
          inMode: true,
        });
        placed = true;
      }
    }
    this.resizing.confirmResize();
    // After the confirm, which clears it: the click that follows this press must not sort.
    this.placeClick = placed;
  }

  /**
   * A click on a sortable header sorts (Shift adds a key), when the press started on that same
   * header and not on a part marked `data-wj-grid-no-sort` (a resize handle, a menu glyph). A
   * click with no press before it, as a screen reader sends, sorts too.
   */
  protected onClick(event: MouseEvent): void {
    const cell = this.ownCell(event.target);
    const pressed = this.pressedCell;
    this.pressedCell = null;
    if (this.placeClick) {
      this.placeClick = false;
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
    const column = this.resolved()[Number(cell.dataset['col'])];
    if (column?.source.sortable) {
      this.sortFromHeader(column.id, event.shiftKey);
    }
  }

  /** Applies a header action to the sort and announces the result. */
  private sortFromHeader(columnId: string, additive: boolean): void {
    const sortable = this.sortableIds();
    this.sort.set(applySortAction(this.sort(), columnId, additive, (id) => sortable.has(id)));
    this.announcer.announce(this.sortSentence());
  }

  /** The effective sort in words: `sortedBy` its keys, or `notSorted`. */
  private sortSentence(): string {
    const texts = this.intl.texts();
    const keys = this.sortKeys().map((key) => ({
      header: this.headerOf(key.columnId),
      direction: key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
    }));
    return keys.length > 0 ? texts.sortedBy(keys) : texts.notSorted;
  }

  /**
   * Applies a sort item of the header menu (#265, § 6) and announces the result after focus is
   * back on the header, as a sort from the header would. A checked radio changes nothing and
   * announces nothing.
   */
  private sortFromMenu(columnId: string, command: WjGridSortCommand): void {
    if (
      (command === 'asc' || command === 'desc') &&
      this.sortState().get(columnId)?.direction === command
    ) {
      return;
    }
    const sortable = this.sortableIds();
    this.sort.set(applySortCommand(this.sort(), columnId, command, (id) => sortable.has(id)));
    this.announcer.announceLater(() => this.sortSentence());
  }

  /**
   * The width a column takes while stuck, and its share of the table's minimum width, in rem:
   * its resized width, else its `width`, else its `minWidth`, else the default (#263, D4).
   */
  private pinnedWidth(column: WjGridResolvedColumn<T>): number {
    return (
      this.resizing.resizedWidth(column) ??
      column.source.width ??
      column.source.minWidth ??
      DEFAULT_MIN_WIDTH
    );
  }

  private headerOf(columnId: string): string {
    return this.columns().find((c) => c.id === columnId)?.header ?? columnId;
  }

  private headerCellOf(columnId: string): HTMLElement | null {
    const index = this.resolved().findIndex((c) => c.id === columnId);
    return index < 0 ? null : this.cellAt(0, index);
  }

  protected isRtl(): boolean {
    return getComputedStyle(this.host).direction === 'rtl';
  }

  /**
   * Interaction mode: Tab and Shift+Tab cycle through the cell's widgets, wrapping (focus stays
   * in the cell on purpose); Escape or F2 go back to the cell. Every other key is the content's.
   */
  private onInteractionKey(event: KeyboardEvent, cell: HTMLElement): void {
    if (cell !== this.openCell) {
      return;
    }
    if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const widgets = widgetsOf(cell);
      if (widgets.length === 0) {
        return;
      }
      event.preventDefault();
      const step = event.shiftKey ? -1 : 1;
      const index = widgets.findIndex((w) => w.contains(event.target as Node));
      const next = index < 0 ? (step > 0 ? 0 : widgets.length - 1) : index + step;
      widgets[(next + widgets.length) % widgets.length].focus();
    } else if (event.key === 'Escape' || event.key === 'F2') {
      event.preventDefault();
      this.closeCell();
      cell.focus({ preventScroll: true });
    }
  }

  /** Gives the cell's widgets their Tab order back and switches to interaction mode. */
  private openCellAt(cell: HTMLElement): void {
    if (this.openCell && this.openCell !== cell) {
      reparkWidgets(this.openCell);
    }
    unparkWidgets(cell);
    this.openCell = cell;
    this.active.set({ ...this.activeAt(this.positionOf(cell)), mode: 'interaction' });
  }

  /** Parks the open cell's widgets again and switches back to navigation mode. */
  private closeCell(): void {
    if (this.openCell?.isConnected) {
      reparkWidgets(this.openCell);
    }
    this.openCell = null;
    const active = this.active();
    if (active?.mode === 'interaction') {
      this.active.set({ ...active, mode: 'navigation' });
    }
  }

  protected onFocusIn(event: FocusEvent): void {
    if (event.target === this.host) {
      const active = this.active();
      if (active) {
        this.cellAt(active.row, active.col)?.focus({ preventScroll: true });
      }
      return;
    }
    const cell = this.ownCell(event.target);
    if (!this.active() || !cell) {
      return;
    }
    this.hasFocus = true;
    this.moved = true;
    this.lastFocused = event.target as HTMLElement;
    if (event.target !== cell) {
      // A click on a widget, or the app focusing one: interaction mode in that cell.
      if (cell !== this.openCell) {
        this.openCellAt(cell);
      }
      return;
    }
    if (this.openCell) {
      this.closeCell();
    }
    const active = this.active();
    const { row, col } = this.positionOf(cell);
    if (active && (row !== active.row || col !== active.col)) {
      this.active.set(this.activeAt({ row, col }));
    }
    if (this.resizing.draft() || this.moving.moveMode || this.drag.columnDrag()) {
      // No tooltip during a resize (it would cover the edge, § 6), a move or a column drag.
      return;
    }
    // Keyboard focus, and a tap (which also fired pointerover), show the tooltip at once.
    const truncated = this.cellTooltip.tooltipTarget(cell);
    if (truncated) {
      this.cellTooltip.showTooltip(truncated, true);
    } else {
      this.cellTooltip.hideIfOpen();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const target = event.target as Element;
    this.cellTooltip.hideIfOpen();
    // Decided after the render: a re-sort that moved the focused element has been refocused by
    // the effect by then, and a removed element is recovered by it.
    queueMicrotask(() => {
      const current = this.host.ownerDocument.activeElement;
      const mode = this.resizing.resizeMode;
      if (mode && current !== this.headerCellOf(mode.columnId)) {
        // Focus left the header in resize mode: the width shown is kept (§ 4.1).
        this.resizing.confirmResize();
      }
      if (
        this.moving.moveMode &&
        target.isConnected &&
        this.ownCell(current)?.dataset['row'] !== '0'
      ) {
        // Focus left the header row in move mode: the order shown is kept (§ 6).
        this.moving.confirmMove();
      }
      if (this.openCell && !this.openCell.contains(current) && target.isConnected) {
        // Focus left the open cell (a click elsewhere, or the content's own logic).
        this.closeCell();
      }
      if (this.ownCell(current) || !target.isConnected) {
        return;
      }
      this.hasFocus = false;
    });
  }

  /**
   * Moves DOM focus to the active cell when the grid holds focus, or to the header cell of its
   * column when its row is not rendered (error, loading), then reveals it after a key.
   */
  private syncFocus(active: ActiveCell | null): void {
    if (!active) {
      return;
    }
    const target = this.cellAt(active.row, active.col) ?? this.cellAt(0, active.col);
    if (!target) {
      return;
    }
    const open = this.openCell;
    if (open && (open !== target || active.mode !== 'interaction' || !open.isConnected)) {
      // The data moved the active cell elsewhere (or switched the mode back): park the old one.
      this.closeCell();
    }
    if (this.hasFocus) {
      const doc = this.host.ownerDocument;
      const current = doc.activeElement;
      const lost = current === null || current === doc.body;
      const last = this.lastFocused;
      if (lost && this.openCell === target && last?.isConnected && target.contains(last)) {
        // A re-sort moved the row with focus inside a widget: back to that widget.
        last.focus({ preventScroll: true });
      } else if (lost || (this.ownCell(current) && !target.contains(current))) {
        // A template re-created under the focus: back to the cell, in navigation mode.
        if (this.openCell) {
          this.closeCell();
        }
        target.focus({ preventScroll: true });
      } else if (!target.contains(current)) {
        // Focus went elsewhere on the page: never take it back.
        this.hasFocus = false;
      }
    }
    const reveal = this.revealPending;
    this.revealPending = null;
    if (reveal === 'top') {
      // A sticky header cell is always in view: show the top of the data too.
      this.host.scrollTop = 0;
    }
    if (reveal) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  private activeAt({ row, col }: GridPosition): ActiveCell {
    return {
      row,
      col,
      rowKey: row > 0 ? this.keys()[row - 1] : null,
      columnId: this.resolved()[col].id,
      mode: 'navigation',
    };
  }

  private positionOf(cell: HTMLElement): GridPosition {
    return { row: Number(cell.dataset['row']), col: Number(cell.dataset['col']) };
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

  private warnInDevMode(): void {
    let duplicatesWarned = false;
    effect(() => {
      const keys = this.keys();
      if (!duplicatesWarned && new Set(keys).size !== keys.length) {
        duplicatesWarned = true;
        console.warn('wj-grid: duplicate row keys; set a unique rowId.');
      }
    });
    // Each problem once per key: a column and value for the widths (#261, § 2).
    const warned = new Set<string>();
    const warnOnce = (key: string, message: string): void => {
      if (!warned.has(key)) {
        warned.add(key);
        console.warn(message);
      }
    };
    effect(() => {
      const widths = this.widths();
      for (const column of this.resolved()) {
        const { id, source, bounds } = column;
        if (!source.resizable) {
          continue;
        }
        if (source.maxWidth !== undefined && source.maxWidth < bounds.min) {
          warnOnce(
            `${id}:max=${source.maxWidth}`,
            `wj-grid: column "${id}" has a maxWidth below its minimum; the maximum is raised.`,
          );
        }
        if (!Object.hasOwn(widths, id)) {
          continue;
        }
        const value = widths[id];
        if (!usableWidth(value)) {
          warnOnce(
            `${id}=${value}`,
            `wj-grid: widths["${id}"] is not a positive number; it is ignored.`,
          );
        } else if (value < bounds.min || value > bounds.max) {
          warnOnce(
            `${id}=${value}`,
            `wj-grid: column "${id}" has a width outside its bounds; it is clamped.`,
          );
        }
      }
    });
    // Column order and visibility (#262, § 11).
    effect(() => {
      const repeated = duplicateIds(this.order());
      if (repeated.length > 0) {
        warnOnce(
          'order-duplicates',
          `wj-grid: order repeats ${repeated.map((id) => `"${id}"`).join(', ')}; the first wins.`,
        );
      }
    });
    effect(() => {
      const keep = this.alwaysShown();
      for (const c of this.columns()) {
        if (c.visible === false && (!c.hideable || c.id === keep)) {
          warnOnce(
            'visible-not-hideable',
            `wj-grid: column "${c.id}" has visible: false but the user cannot hide it; it is shown.`,
          );
        }
      }
    });
    afterNextRender(() => {
      if (!this.ariaLabel() && !this.ariaLabelledby()) {
        console.warn('wj-grid: the grid has no accessible name; set ariaLabel or ariaLabelledby.');
      }
      const keep = this.columns().find((c) => c.id === this.alwaysShown());
      if (keep?.hideBelow !== undefined) {
        console.warn(
          `wj-grid: column "${keep.id}" never hides (it is the row header, or the first declared ` +
            'column); ' +
            'its hideBelow is ignored.',
        );
      }
    });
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
      order: grid.order,
      visibility: grid.visibility,
      widths: grid.widths,
      pinning: grid.pinning,
      resolved: grid.resolved,
      effectiveIds: grid.effectiveIds,
      displayOrder: grid.displayOrder,
      chosenSides: grid.chosenSides,
      pinLayout: grid.pinLayout,
      alwaysShown: grid.alwaysShown,
      chooserAvailable: grid.chooserAvailable,
      widthRem: grid.widthRem,
      sortState: grid.sortState,
      rootFontSize: grid.rootFontSize,
      scrollTop: grid.scrollTop,
      viewportHeight: grid.viewportHeight,
      gesture: grid.gesture,
      active: grid.active,
      tooltip: grid.tooltip,
      menuElement: grid.menuElement,
      get hasFocus() {
        return grid.hasFocus;
      },
      set hasFocus(value) {
        grid.hasFocus = value;
      },
      get placeClick() {
        return grid.placeClick;
      },
      set placeClick(value) {
        grid.placeClick = value;
      },
      get revealPending() {
        return grid.revealPending;
      },
      set revealPending(value) {
        grid.revealPending = value;
      },
      activeAt: (position) => grid.activeAt(position),
      cellAt: (row, col) => grid.cellAt(row, col),
      headerCellOf: (columnId) => grid.headerCellOf(columnId),
      headerOf: (columnId) => grid.headerOf(columnId),
      pinnedWidth: (column) => grid.pinnedWidth(column),
      ownCell: (target) => grid.ownCell(target),
      isRtl: () => grid.isRtl(),
      sortSentence: () => grid.sortSentence(),
      sortFromMenu: (columnId, command) => grid.sortFromMenu(columnId, command),
      endGesture: (how) => grid.endGesture(how),
      get announcer() {
        return grid.announcer;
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
