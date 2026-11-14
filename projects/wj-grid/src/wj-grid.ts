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
  clamp,
  nextCell,
  pageRows,
  recoverFocus,
} from './grid-navigation';
import { isTruncated, placeTooltip } from './grid-tooltip';
import { parkWidgets, reparkWidgets, unparkWidgets, widgetsOf } from './grid-widgets';
import {
  HeaderBounds,
  MoveTarget,
  applyMoveKey,
  dropTarget,
  duplicateIds,
  edgeScrollStep,
  effectiveOrder,
  listStep,
  move,
  sameShown,
} from './column-order';
import { applyResizeKey, clampWidth, measureFit, pointerWidth } from './column-resize';
import { DEFAULT_MIN_WIDTH, WjGridResolvedColumn, resolveColumn } from './resolve-column';
import { SortColumn, sortColumn, sortRows } from './sort-rows';
import { visibleRange } from './visible-range';
import { WjGridAlign, WjGridColumn } from './wj-grid-column';
import { WjGridIntl } from './wj-grid-intl';
import {
  WjGridSortCommand,
  WjGridSortDirection,
  WjGridSortKey,
  applySortAction,
  applySortCommand,
  effectiveKeys,
} from './wj-grid-sort';
import { MenuCloseReason, WjGridHeaderMenu } from './header-menu/wj-grid-header-menu';
import { MenuItem, MenuItemId, menuItems } from './header-menu/menu-item';
import {
  ChooserAnnouncement,
  ChooserDirection,
  ChooserRow,
  WjGridColumnChooser,
} from './column-chooser/wj-grid-column-chooser';
import { WjGridApi } from './wj-grid-api';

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

/**
 * How far a pointer pressed on a resize handle (#261, § 4.1) or a header (#262, § 9) moves before
 * it drags, in px.
 */
const DRAG_THRESHOLD = 4;

/** The band along each edge of the grid where a column drag scrolls it sideways, in rem (§ 9). */
const EDGE_SCROLL_ZONE = 3;

/** Half the width of the drop line of a column drag, in rem, as `.drop-line` draws it. */
const DROP_LINE_HALF = 0.0625;

/** The delay of a width announcement after the last step, and of a pointer entry, in ms. */
const ANNOUNCE_DELAY = 300;

/** How long the pointer rests on a truncated cell before its tooltip shows, in ms. */
const TOOLTIP_SHOW_DELAY = 500;

/** How long a tooltip stays after the pointer leaves, so the pointer can reach it, in ms. */
const TOOLTIP_HIDE_DELAY = 300;

/** Appended to an announcement that repeats the previous one, so it is read again. */
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);

/** Per-grid ids for the elements that describe sortable and resizable headers. */
let nextGridId = 0;

/** A `widths` entry the grid uses: a finite number above zero. */
function usableWidth(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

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
 * A pointer pressed on a resize handle: Pressed, then Dragging once it moved far enough. The
 * fields a pointer move updates are writable: the gesture is a plain field, written in place on
 * every move rather than copied.
 */
interface Press {
  readonly columnId: string;
  readonly pointerId: number;
  readonly startX: number;
  /** The column's width when the press began, in rem, to cancel a drag. */
  readonly original: number;
  readonly handle: HTMLElement;
  /** The pending animation frame of a drag, or 0. */
  frame: number;
  lastX: number;
  dragging: boolean;
  /** Removes the gesture's listeners from the handle. */
  readonly detach: () => void;
}

/**
 * What the user is doing with a column (#262, D15): one gesture at a time, so a press on a
 * handle, resize mode and move mode never overlap. In move mode `target` is where the column is
 * shown until the mode ends, or null while it stays in place (D8).
 */
type Gesture =
  | { readonly kind: 'idle' }
  | ({ readonly kind: 'resize-press' } & Press)
  | { readonly kind: 'resize-mode'; readonly columnId: string; readonly original: number }
  | { readonly kind: 'move-mode'; readonly columnId: string; readonly target: MoveTarget | null }
  | ({ readonly kind: 'move-press' } & ColumnPress);

/**
 * A mouse pressed on a header (#262, § 9): Pressed, then Dragging once it moved far enough. The
 * fields a pointer move or a frame updates are writable, as in `Press`.
 */
interface ColumnPress {
  readonly columnId: string;
  readonly pointerId: number;
  readonly startX: number;
  lastX: number;
  readonly header: HTMLElement;
  /** The pending animation frame of a drag, or 0. */
  frame: number;
  /** The time of the last frame of a drag, to scale the edge scroll. */
  lastTime: number;
  dragging: boolean;
  /** The shown headers in content coordinates, measured once when the drag starts. */
  bounds: readonly HeaderBounds[];
  /** Removes the gesture's listeners from the header. */
  readonly detach: () => void;
}

const IDLE: Gesture = { kind: 'idle' };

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
    '[class.wj-grid-dragging]': 'draft()?.inMode === false',
    '[class.wj-grid-moving-column]': 'columnDrag() !== null',
    // A finger was the last pointer on the grid: the menu glyph and items take 48 px targets, and
    // handles take no presses (#265, D6).
    '[class.wj-grid-touch]': 'touchPointer()',
    // Keeps a revealed cell below the sticky header (WCAG 2.4.11).
    '[style.scroll-padding-top.rem]': 'headerHeight()',
    '(scroll)': 'onScroll()',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'onFocusIn($event)',
    '(focusout)': 'onFocusOut($event)',
    // Delegated: pointerenter and pointerleave do not bubble.
    '(pointerover)': 'onPointerOver($event)',
    '(pointerout)': 'onPointerOut($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(click)': 'onClick($event)',
    '(contextmenu)': 'onContextMenu($event)',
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

  /** The user can move columns. Off by default. */
  readonly reorderColumns = input(false, { transform: booleanAttribute });

  /** CSS classes for a row, from the row and its index in the displayed order. */
  readonly rowClass = input<(row: T, index: number) => WjGridClass>();

  /** CSS classes for a cell, from its value, its row and its column. */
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
   * The width shown while a column is dragged (`inMode` false) or in resize mode (`inMode` true),
   * in rem; null otherwise (#261, § 4.1). Never written to `widths` before the gesture ends.
   */
  protected readonly draft = signal<{ columnId: string; width: number; inMode: boolean } | null>(
    null,
  );

  /**
   * A column drag under way (§ 9), with the content x of its drop line, or null while the drop
   * would change nothing; null outside a drag.
   */
  protected readonly columnDrag = signal<{ line: number | null } | null>(null);

  /**
   * The last pointer pressed on the grid was a finger (#261, § 3). Set by every press, before the
   * next touch starts, as the browser reads `touch-action` when a touch begins.
   */
  protected readonly touchPointer = signal(false);

  /** The last sort or resize announced, read by the live region; never cleared. */
  protected readonly announcement = signal('');

  /** The id of the column whose header menu is open, or null (#265, § 1). */
  protected readonly menuColumn = signal<string | null>(null);

  /**
   * The open chooser, and where focus goes when it closes: the header its menu came from, or the
   * element that had focus when the app opened it. Null while closed.
   */
  protected readonly chooserOpen = signal<
    { columnId: string } | { element: HTMLElement | null } | null
  >(null);

  /** The chooser's last announcement: it has its own live region, as the modal makes ours inert. */
  protected readonly chooserAnnouncement = signal<ChooserAnnouncement | null>(null);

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
    () => this.reorderColumns() || this.columns().some((c) => this.canHide(c)),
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

  /** The columns shown at the grid's current width, in display order. */
  private readonly shownColumns = computed(() => {
    const ids = this.hiddenIds();
    const hidden = new Set(ids ? ids.split(HIDDEN_SEPARATOR) : []);
    const byId = new Map(this.columns().map((c) => [c.id, c]));
    return this.displayOrder().flatMap((id) => {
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
  protected readonly anyMenu = computed(() => this.columns().some((c) => this.columnHasMenu(c)));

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
    () =>
      new Map<string, ColumnLayout>(
        this.resolved().map((column) => {
          const width = this.resizedWidth(column);
          return [
            column.id,
            width === null
              ? { flex: column.flex, minWidth: column.minWidth, maxWidth: column.maxWidth }
              : { flex: `0 0 ${width}rem`, minWidth: null, maxWidth: null },
          ];
        }),
      ),
    { equal: sameLayout },
  );

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  protected readonly tableMinWidth = computed(() =>
    this.resolved().reduce(
      (sum, c) =>
        sum + (this.resizedWidth(c) ?? c.source.width ?? c.source.minWidth ?? DEFAULT_MIN_WIDTH),
      0,
    ),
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
        const menu = this.hasMenu(column);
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

  /** The items of the open menu; none closes it (an effect in the constructor). */
  protected readonly menuItemsOf = computed(() => {
    const id = this.menuColumn();
    const column = id === null ? undefined : this.resolved().find((c) => c.id === id);
    return column ? this.itemsOf(column) : [];
  });

  /**
   * The whole sort in words, at the start of the menu's sort group (D14): the sentence a sort
   * from the header announces, so keys on hidden columns are named too.
   */
  protected readonly menuCaption = computed(() =>
    this.menuColumn() === null ? '' : this.sortSentence(),
  );

  /** The accessible name of the open menu. */
  protected readonly menuLabel = computed(() => {
    const id = this.menuColumn();
    return id === null ? '' : this.intl.texts().menuLabel(this.headerOf(id));
  });

  /** Every declared column, in display order, as the chooser lists it (D12). */
  protected readonly chooserRows = computed<ChooserRow[]>(() => {
    const byId = new Map(this.columns().map((c) => [c.id, c]));
    const width = this.widthRem();
    const keep = this.alwaysShown();
    const visibility = this.visibility();
    const declared = this.effectiveIds().flatMap((id) => byId.get(id) ?? []);
    return declared.map((c, i) => {
      const hideable = this.canHide(c);
      const space = c.id !== keep && width < (c.hideBelow ?? 0);
      return {
        id: c.id,
        header: c.header,
        checked: hideable ? (visibility[c.id] ?? c.visible ?? true) : true,
        hideable,
        reason: space ? 'space' : hideable ? null : 'cannot-hide',
        position: i + 1,
        count: declared.length,
      };
    });
  });

  /** Reset columns would write something (D12): either model is not empty. */
  protected readonly chooserCanReset = computed(
    () => this.order().length > 0 || Object.keys(this.visibility()).length > 0,
  );

  /** The drop line in rem: its offset from the content's left edge, its top and its height. */
  protected readonly dropLine = computed(() => {
    const line = this.columnDrag()?.line;
    if (line === undefined || line === null) {
      return null;
    }
    const rem = this.rootFontSize();
    return { left: line / rem, top: this.scrollTop() / rem, height: this.viewportHeight() / rem };
  });

  // ----- Plain fields: not signals, as they never change or nothing renders from them -----

  /** Per-grid id prefix for the descriptions of sortable and resizable headers. */
  protected readonly gridId = `wj-grid-${nextGridId++}`;

  /** What `apiReady` emits (D11); calls after destroy do nothing. */
  private readonly api: WjGridApi<T> = {
    openColumnChooser: () => {
      if (!this.destroyed) {
        const element = this.host.ownerDocument.activeElement;
        this.openChooser({ element: element instanceof HTMLElement ? element : null });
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

  /**
   * Whether the last two presses on a handle reached Dragging (§ 4.1): a double-click that
   * follows a drag does not fit.
   */
  private lastPressDragged = false;

  private previousPressDragged = false;

  /** The press placed an edge in resize mode, or dragged a column: its click does not sort. */
  private placeClick = false;

  /** A pending width or entry announcement. */
  private announceTimer: ReturnType<typeof setTimeout> | undefined;

  private chooserSeq = 0;

  /** The cell whose text the open tooltip shows. */
  private tooltipCell: HTMLElement | null = null;

  /** Opened by focus (it follows the cell when the grid scrolls) or by the pointer. */
  private tooltipByFocus = false;

  /** The cell a pointer rests on, waiting for the show delay. */
  private pendingTooltipCell: HTMLElement | null = null;

  private showTimer: ReturnType<typeof setTimeout> | undefined;

  private hideTimer: ReturnType<typeof setTimeout> | undefined;

  /** Escape closes the tooltip first, wherever focus is (WCAG 1.4.13); the next one goes on. */
  private readonly onTooltipEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.tooltipCell) {
      event.preventDefault();
      event.stopPropagation();
      this.hideTooltip();
    }
  };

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
          if (this.movePress?.dragging) {
            this.cancelColumnDrag();
          }
          // A drag resizes the header row on every frame; nothing needs a new measure then.
          if (!this.pressed?.dragging) {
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
      this.hideTooltip();
      clearTimeout(this.announceTimer);
      this.release();
      this.endColumnPress();
    });

    // A gesture whose column left the shown columns (removed, or hidden by `hideBelow`) ends
    // silently; columns replaced with the same ids leave it running (§ 4.4).
    effect(() => {
      const ids = new Set(this.resolved().map((c) => c.id));
      untracked(() => {
        const gesture = this.gesture();
        const id = gesture.kind === 'idle' ? this.draft()?.columnId : gesture.columnId;
        if (id === undefined || ids.has(id)) {
          return;
        }
        if (gesture.kind === 'move-mode') {
          // The mode ends without a word: a pending step announcement goes too (§ 6).
          clearTimeout(this.announceTimer);
          this.gesture.set(IDLE);
        } else if (gesture.kind === 'move-press') {
          this.endColumnPress();
        } else {
          this.release();
          this.finishResize();
        }
      });
    });

    // The open menu closes when its column is no longer shown (focus falls to the active cell)
    // or has no items left (to the header); rows, sort, widths and language leave it open (§ 5).
    effect(() => {
      const ids = new Set(this.resolved().map((c) => c.id));
      const empty = this.menuItemsOf().length === 0;
      untracked(() => {
        const id = this.menuColumn();
        if (id !== null && (!ids.has(id) || empty)) {
          this.closeMenu(true);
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
    clearTimeout(this.showTimer);
    this.pendingTooltipCell = null;
    if (this.tooltipCell) {
      // A tooltip opened by focus follows its cell (a reveal scroll just brought it in view);
      // one opened by the pointer, or a cell scrolled out of view, closes.
      if (this.tooltipByFocus && this.inView(this.tooltipCell)) {
        this.positionTooltip();
      } else {
        this.hideTooltip();
      }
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
    if (this.pressed) {
      // A pointer is down on a handle: Escape cancels a drag, every other key waits (§ 4.1).
      event.preventDefault();
      if (event.key === 'Escape') {
        const press = this.pressed;
        this.release();
        if (press.dragging) {
          this.announce(
            this.intl
              .texts()
              .widthCancelled(this.headerOf(press.columnId), this.share(press.original)),
          );
          this.finishResize();
        }
      }
      return;
    }
    const columnPress = this.movePress;
    if (columnPress) {
      // A mouse is down on a header: Escape ends the press or cancels its drag, every other key
      // waits (§ 9).
      event.preventDefault();
      if (event.key === 'Escape') {
        if (columnPress.dragging) {
          this.cancelColumnDrag();
        } else {
          this.endColumnPress();
        }
        // The press was given up: its click does not sort.
        this.placeClick = true;
      }
      return;
    }
    if (this.resizeMode) {
      this.onResizeKey(event);
      return;
    }
    if (this.moveMode) {
      this.onMoveKey(event);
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
    if (header && this.hasMenu(header) && isMenuKey(event)) {
      event.preventDefault();
      if (!event.repeat) {
        this.openMenu(header.id);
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
      this.enterResizeMode(header, this.currentWidth(header), true);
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
        pageRows: pageRows(this.viewportHeight(), rowPx, this.headerHeight() * this.rootFontSize()),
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
    if (cell && this.startColumnPress(event, cell)) {
      return;
    }
    const mode = this.resizeMode;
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
        this.draft.set({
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
    this.confirmResize();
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
    if (this.moveMode) {
      this.onMoveClick(event, cell, pressed);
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
    this.announce(this.sortSentence());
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
    this.announceLater(() => this.sortSentence());
  }

  /** Writes the live region. */
  private announce(text: string): void {
    clearTimeout(this.announceTimer);
    // The same words twice in a row would not be read again: a trailing no-break space toggles.
    this.announcement.update((previous) => (previous === text ? `${text}${NO_BREAK_SPACE}` : text));
  }

  /** Writes the live region after a pause, replacing a pending announcement. */
  private announceLater(text: () => string): void {
    clearTimeout(this.announceTimer);
    this.announceTimer = setTimeout(() => this.announce(text()), ANNOUNCE_DELAY);
  }

  // ----- Header menu (#265, docs/designs/wj-grid-265-header-menu.md) -----

  /** A header has a menu when it has items (#262 D10). */
  protected hasMenu(column: WjGridResolvedColumn<T>): boolean {
    return this.columnHasMenu(column.source);
  }

  /**
   * The column sorts, resizes or can be hidden; or it is the always-shown column and the chooser
   * is available, so Columns… stays reachable once every other column is hidden (D10).
   */
  private columnHasMenu(column: WjGridColumn<T>): boolean {
    return (
      !!(column.sortable || column.resizable) ||
      this.canHide(column) ||
      (column.id === this.alwaysShown() && this.chooserAvailable())
    );
  }

  /** The user can hide this column: it is `hideable` and not the always-shown column (D4). */
  private canHide(column: WjGridColumn<T>): boolean {
    return !!column.hideable && column.id !== this.alwaysShown();
  }

  private itemsOf(column: WjGridResolvedColumn<T>): MenuItem[] {
    return menuItems(
      column.source,
      {
        columns: this.columns(),
        widths: this.widths(),
        sort: this.sortState(),
        chooser: this.chooserAvailable() && this.columnHasMenu(column.source),
        hideable: this.canHide(column.source),
        reorder: this.reorderColumns(),
        shownCount: this.resolved().length,
      },
      this.intl.texts(),
    );
  }

  /**
   * Opens a header's menu, or closes it when it is open (the glyph toggles). The header becomes
   * the active cell, so focus comes back to it. Never in resize mode or during a press.
   */
  protected openMenu(columnId: string): void {
    if (this.menuColumn() === columnId) {
      this.closeMenu(true);
      return;
    }
    if (this.gesture().kind !== 'idle' || this.chooserOpen()) {
      return;
    }
    const index = this.resolved().findIndex((c) => c.id === columnId);
    const column = this.resolved()[index];
    if (!column || this.itemsOf(column).length === 0) {
      return;
    }
    this.hideTooltip();
    const active = this.active();
    if (active?.row !== 0 || active.col !== index) {
      this.active.set(this.activeAt({ row: 0, col: index }));
    }
    this.menuColumn.set(columnId);
  }

  /**
   * Closes the open menu (§ 1, rule 3). Only when focus is in the menu does it move: to the
   * header with `focusHeader`, or to the active cell when the header is gone. Runs before the
   * menu is removed, so focus never falls to the body.
   */
  private closeMenu(focusHeader: boolean): void {
    const id = this.menuColumn();
    if (id === null) {
      return;
    }
    const menu = this.menuElement()?.nativeElement as HTMLElement | undefined;
    if (focusHeader && menu?.contains(this.host.ownerDocument.activeElement)) {
      const header = this.headerCellOf(id);
      if (header) {
        header.focus({ preventScroll: true });
      } else {
        // The effect after the render focuses the active cell.
        this.hasFocus = true;
      }
    }
    this.menuColumn.set(null);
  }

  protected onMenuClosed(reason: MenuCloseReason): void {
    this.closeMenu(reason !== 'outside');
  }

  /** Runs a chosen item: focus goes back to the header first (§ 6). */
  protected runMenuCommand(columnId: string, item: MenuItemId): void {
    this.closeMenu(true);
    const column = this.resolved().find((c) => c.id === columnId);
    if (!column) {
      return;
    }
    switch (item) {
      case 'sort-asc':
        this.sortFromMenu(columnId, 'asc');
        break;
      case 'sort-desc':
        this.sortFromMenu(columnId, 'desc');
        break;
      case 'sort-add':
        this.sortFromMenu(columnId, 'add');
        break;
      case 'sort-remove':
        this.sortFromMenu(columnId, 'remove');
        break;
      case 'resize':
        this.enterResizeMode(column, this.currentWidth(column), true);
        break;
      case 'fit':
        this.fitColumn(column, this.currentWidth(column), true);
        break;
      case 'reset-width':
        this.resetWidth(column, true);
        break;
      case 'reset-all-widths':
        this.resetAllWidths();
        break;
      case 'move':
        this.enterMoveMode(columnId);
        break;
      case 'hide':
        this.hideFromMenu(columnId);
        break;
      case 'columns':
        this.openChooser({ columnId });
        break;
    }
  }

  /** The header the open menu is placed under, looked up when the menu needs it. */
  protected menuAnchor(columnId: string): () => HTMLElement | null {
    return () => this.headerCellOf(columnId);
  }

  /**
   * Shift+F10 also fires `contextmenu` in some browsers: the browser's menu must not open over
   * the grid's. A right-click elsewhere keeps the browser's menu.
   */
  protected onContextMenu(event: MouseEvent): void {
    if (this.menuColumn() !== null || this.chooserOpen()) {
      event.preventDefault();
    }
  }

  // ----- Column chooser and Hide column (#262, docs/designs/wj-grid-262-column-reorder.md § 8) -----

  /**
   * Opens the chooser (D11). A gesture ends first, keeping its width as a release would; then the
   * menu and the tooltip close.
   */
  private openChooser(returnTo: { columnId: string } | { element: HTMLElement | null }): void {
    if (this.chooserOpen()) {
      return;
    }
    if (!this.chooserAvailable()) {
      if (isDevMode()) {
        console.warn(
          'wj-grid: openColumnChooser() needs a hideable column or reorderColumns; ignored.',
        );
      }
      return;
    }
    const press = this.pressed;
    if (press) {
      this.release();
      if (press.dragging) {
        const width = this.widthAt(press.columnId, press.lastX) ?? press.original;
        this.commit(press.columnId, press.original, width);
      }
    }
    const columnPress = this.movePress;
    if (columnPress) {
      // A drag drops where it is, as a release would.
      const target = columnPress.dragging ? this.dropAt(columnPress, columnPress.lastX) : null;
      this.endColumnPress();
      if (target) {
        this.dropColumn(columnPress.columnId, target);
      }
    }
    this.confirmResize();
    this.confirmMove();
    this.closeMenu(false);
    this.hideTooltip();
    this.chooserAnnouncement.set(null);
    this.chooserOpen.set(returnTo);
  }

  /** Writes a column's visibility when the user can change it and it changes. */
  private setVisible(columnId: string, visible: boolean): boolean {
    const column = this.columns().find((c) => c.id === columnId);
    if (!column || !this.canHide(column)) {
      return false;
    }
    if ((this.visibility()[columnId] ?? column.visible ?? true) === visible) {
      return false;
    }
    this.visibility.update((visibility) => ({ ...visibility, [columnId]: visible }));
    return true;
  }

  /** Hide column (CUJ 1): focus moves to the header now in its place, else the previous one. */
  private hideFromMenu(columnId: string): void {
    const index = this.resolved().findIndex((c) => c.id === columnId);
    if (index < 0 || !this.setVisible(columnId, false)) {
      return;
    }
    const shown = this.resolved().length;
    if (shown > 0) {
      this.hasFocus = true;
      this.active.set(this.activeAt({ row: 0, col: Math.min(index, shown - 1) }));
    }
    this.announceLater(() => this.intl.texts().columnHidden(this.headerOf(columnId)));
  }

  private chooserSay(text: string): void {
    this.chooserAnnouncement.set({ text, seq: this.chooserSeq++ });
  }

  protected onChooserToggle({ id, visible }: { id: string; visible: boolean }): void {
    if (this.setVisible(id, visible)) {
      const texts = this.intl.texts();
      const header = this.headerOf(id);
      this.chooserSay(visible ? texts.columnShown(header) : texts.columnHidden(header));
    }
  }

  /** One place up or down the list of declared columns (D13). */
  protected onChooserMove({ id, direction }: { id: string; direction: ChooserDirection }): void {
    const order = this.effectiveIds();
    const declared = this.columns().map((c) => c.id);
    const target = listStep(order, declared, id, direction === 'up' ? 'start' : 'end');
    if (!target) {
      return;
    }
    const next = move(order, id, target.anchorId, target.side);
    if (next === order) {
      return;
    }
    this.order.set(next);
    const row = this.chooserRows().find((r) => r.id === id);
    if (row) {
      this.chooserSay(this.intl.texts().chooserPosition(row.header, row.position, row.count));
    }
  }

  /** Reset columns (D12): order and visibility go back to the declared ones; widths stay. */
  protected onChooserReset(): void {
    if (!this.chooserCanReset()) {
      return;
    }
    if (this.order().length > 0) {
      this.order.set([]);
    }
    if (Object.keys(this.visibility()).length > 0) {
      this.visibility.set({});
    }
    this.chooserSay(this.intl.texts().columnsReset);
  }

  /**
   * The dialog closed (D11): focus goes to the header its menu came from, else to the element
   * that had it when the app opened the chooser, else to the active cell.
   */
  protected onChooserClosed(): void {
    const returnTo = this.chooserOpen();
    this.chooserOpen.set(null);
    if (!returnTo) {
      return;
    }
    if ('columnId' in returnTo) {
      const index = this.resolved().findIndex((c) => c.id === returnTo.columnId);
      if (index >= 0) {
        this.active.set(this.activeAt({ row: 0, col: index }));
        this.headerCellOf(returnTo.columnId)?.focus({ preventScroll: true });
        return;
      }
    } else if (returnTo.element?.isConnected) {
      returnTo.element.focus({ preventScroll: true });
      return;
    }
    const active = this.active();
    if (active) {
      this.cellAt(active.row, active.col)?.focus({ preventScroll: true });
    }
  }

  // ----- Move mode (#262, docs/designs/wj-grid-262-column-reorder.md § 6) -----

  /** Move mode: the column and where it is shown until the mode ends (D8). */
  private get moveMode(): Extract<Gesture, { kind: 'move-mode' }> | null {
    const gesture = this.gesture();
    return gesture.kind === 'move-mode' ? gesture : null;
  }

  /** The column's header, its shown position from 1 and the number of shown columns. */
  private placeOf(columnId: string): [string, number, number] {
    const resolved = this.resolved();
    return [
      this.headerOf(columnId),
      resolved.findIndex((c) => c.id === columnId) + 1,
      resolved.length,
    ];
  }

  /** Move column (CUJ 2): focus is back on the header, which stays in place until a key. */
  private enterMoveMode(columnId: string): void {
    this.hideTooltip();
    this.gesture.set({ kind: 'move-mode', columnId, target: null });
    this.announceLater(() => this.intl.texts().moveStarted(...this.placeOf(columnId)));
  }

  /** A key in move mode, through the key table (§ 6). */
  private onMoveKey(event: KeyboardEvent): void {
    const mode = this.moveMode!;
    const result = applyMoveKey(mode.target, event, {
      order: this.effectiveIds(),
      shownIds: new Set(this.resolved().map((c) => c.id)),
      columnId: mode.columnId,
      rtl: this.isRtl(),
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const texts = this.intl.texts();
    switch (result.effect) {
      case 'step':
        this.showMoveAt(mode.columnId, result.target);
        this.announceLater(() => texts.columnPosition(...this.placeOf(mode.columnId)));
        break;
      case 'limit':
        this.announce(texts.columnPosition(...this.placeOf(mode.columnId)));
        break;
      case 'confirm':
        this.confirmMove();
        break;
      case 'cancel':
        this.showMoveAt(mode.columnId, null);
        this.gesture.set(IDLE);
        this.announce(texts.moveCancelled(...this.placeOf(mode.columnId)));
        break;
    }
  }

  /** Shows the column at `target`; focus follows its header, which is revealed. */
  private showMoveAt(columnId: string, target: MoveTarget | null): void {
    this.gesture.set({ kind: 'move-mode', columnId, target });
    const col = this.resolved().findIndex((c) => c.id === columnId);
    if (col >= 0) {
      this.revealPending = 'nearest';
      this.active.set(this.activeAt({ row: 0, col }));
    }
  }

  /**
   * A click in move mode (§ 6): on another header it places the column before or after it, by
   * the half clicked, and confirms without sorting; anywhere else in the grid it confirms. A
   * click whose press started on another cell (a pan) leaves the mode on.
   */
  private onMoveClick(
    event: MouseEvent,
    cell: HTMLElement | null,
    pressed: HTMLElement | null,
  ): void {
    if (pressed && pressed !== cell) {
      return;
    }
    // The click that chose Move column in the menu bubbles here once the mode is on.
    if ((event.target as Element).closest('wj-grid-header-menu')) {
      return;
    }
    const mode = this.moveMode!;
    const column =
      cell?.dataset['row'] === '0' ? this.resolved()[Number(cell.dataset['col'])] : undefined;
    if (cell && column && column.id !== mode.columnId) {
      const rect = cell.getBoundingClientRect();
      const leftHalf = event.clientX < rect.left + rect.width / 2;
      this.showMoveAt(mode.columnId, {
        anchorId: column.id,
        side: leftHalf !== this.isRtl() ? 'before' : 'after',
      });
    }
    this.confirmMove();
  }

  /**
   * Ends move mode, writing the order shown to `order` and announcing it when the shown columns
   * changed places; otherwise nothing is written or said.
   */
  private confirmMove(): void {
    const mode = this.moveMode;
    if (!mode) {
      return;
    }
    const shown = this.displayOrder();
    const changed = !sameShown(
      shown,
      this.effectiveIds(),
      new Set(this.resolved().map((c) => c.id)),
    );
    this.gesture.set(IDLE);
    if (changed) {
      this.order.set([...shown]);
      this.announce(this.intl.texts().columnMoved(...this.placeOf(mode.columnId)));
    } else {
      clearTimeout(this.announceTimer);
    }
  }

  // ----- Mouse drag (#262, docs/designs/wj-grid-262-column-reorder.md § 9) -----

  /** The mouse press on a header under way, or null. */
  private get movePress(): Extract<Gesture, { kind: 'move-press' }> | null {
    const gesture = this.gesture();
    return gesture.kind === 'move-press' ? gesture : null;
  }

  /**
   * Starts a press that can drag a column (D6): a primary mouse press on a header, outside its
   * no-sort parts, with `reorderColumns` and no other gesture. Touch and pen move columns
   * through move mode and the chooser. Returns whether it started.
   */
  private startColumnPress(event: PointerEvent, cell: HTMLElement): boolean {
    const target = event.target as Element;
    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0 ||
      !event.isPrimary ||
      !this.reorderColumns() ||
      this.gesture().kind !== 'idle' ||
      cell.dataset['row'] !== '0' ||
      target.closest('[data-wj-grid-no-sort], .resize-handle')
    ) {
      return false;
    }
    const column = this.resolved()[Number(cell.dataset['col'])];
    if (!column) {
      return false;
    }
    try {
      cell.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the listeners below still end the gesture.
    }
    const move = (e: PointerEvent): void => this.onColumnMove(e);
    const up = (e: PointerEvent): void => this.onColumnUp(e);
    const cancel = (e: PointerEvent): void => this.onColumnCancel(e);
    cell.addEventListener('pointermove', move);
    cell.addEventListener('pointerup', up);
    cell.addEventListener('pointercancel', cancel);
    cell.addEventListener('lostpointercapture', cancel);
    this.gesture.set({
      kind: 'move-press',
      columnId: column.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      header: cell,
      frame: 0,
      lastTime: 0,
      dragging: false,
      bounds: [],
      detach: () => {
        cell.removeEventListener('pointermove', move);
        cell.removeEventListener('pointerup', up);
        cell.removeEventListener('pointercancel', cancel);
        cell.removeEventListener('lostpointercapture', cancel);
      },
    });
    return true;
  }

  /** Past the threshold on x the press drags: one frame loop scrolls and places the line. */
  private onColumnMove(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    press.lastX = event.clientX;
    if (press.dragging || Math.abs(event.clientX - press.startX) < DRAG_THRESHOLD) {
      return;
    }
    press.dragging = true;
    press.bounds = this.headerBounds();
    press.lastTime = performance.now();
    this.hideTooltip();
    this.columnDrag.set({ line: null });
    press.frame = requestAnimationFrame((time) => this.dragFrame(press, time));
  }

  /**
   * One frame of a drag: near an edge the grid scrolls, by the time since the last frame, then
   * the drop target is recomputed from the latest pointer x.
   */
  private dragFrame(press: ColumnPress, time: number): void {
    press.frame = 0;
    if (this.movePress !== press) {
      return;
    }
    const { left, right } = this.visibleBox();
    const elapsed = Math.max(0, time - press.lastTime);
    press.lastTime = time;
    const step = edgeScrollStep(
      press.lastX,
      left,
      right,
      EDGE_SCROLL_ZONE * this.rootFontSize(),
      elapsed,
    );
    if (step !== 0) {
      this.host.scrollLeft += step;
    }
    const target = this.dropAt(press, press.lastX);
    const line = target ? this.lineAt(press.bounds, target) : null;
    if (this.columnDrag()?.line !== line) {
      this.columnDrag.set({ line });
    }
    press.frame = requestAnimationFrame((t) => this.dragFrame(press, t));
  }

  /** A release: a drag drops where the pointer is; a press without one lets its click sort. */
  private onColumnUp(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    const target = press.dragging ? this.dropAt(press, event.clientX) : null;
    this.endColumnPress();
    if (target) {
      this.dropColumn(press.columnId, target);
    }
  }

  /** A gesture taken away (pointercancel, lost capture): a drag ends without a write. */
  private onColumnCancel(event: PointerEvent): void {
    const press = this.movePress;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    if (press.dragging) {
      this.cancelColumnDrag();
    } else {
      this.endColumnPress();
    }
  }

  /** Ends a drag without a write and says the column stays where it is. */
  private cancelColumnDrag(): void {
    const press = this.endColumnPress();
    if (press) {
      this.announce(this.intl.texts().moveCancelled(...this.placeOf(press.columnId)));
    }
  }

  /**
   * Ends a press: its frame, its listeners, its pointer capture and the drop line. After a drag
   * the click that follows does not sort. Returns the press, or null when none was under way.
   */
  private endColumnPress(): ColumnPress | null {
    const press = this.movePress;
    if (!press) {
      return null;
    }
    this.gesture.set(IDLE);
    this.columnDrag.set(null);
    cancelAnimationFrame(press.frame);
    press.detach();
    try {
      if (press.header.hasPointerCapture(press.pointerId)) {
        press.header.releasePointerCapture(press.pointerId);
      }
    } catch {
      // The header is gone with its column.
    }
    if (press.dragging) {
      this.placeClick = true;
    }
    return press;
  }

  /** Writes the order with the column moved to `target`, once, and announces its place. */
  private dropColumn(columnId: string, target: MoveTarget): void {
    this.order.set([...move(this.effectiveIds(), columnId, target.anchorId, target.side)]);
    this.announce(this.intl.texts().columnMoved(...this.placeOf(columnId)));
  }

  /** The drop target for a pointer at viewport x `clientX`, or null if nothing would change. */
  private dropAt(press: ColumnPress, clientX: number): MoveTarget | null {
    const x = clientX - this.visibleBox().left + this.host.scrollLeft;
    return dropTarget(press.bounds, x, this.isRtl(), press.columnId);
  }

  /** The visible box of the grid in viewport x: its padding box, without the scrollbar. */
  private visibleBox(): { left: number; right: number } {
    const left = this.host.getBoundingClientRect().left + this.host.clientLeft;
    return { left, right: left + this.host.clientWidth };
  }

  /**
   * The shown headers' edges in content coordinates: x from the left edge of the grid's padding
   * box at scroll 0, so they hold while the grid scrolls (and are negative past it in RTL, where
   * `scrollLeft` is).
   */
  private headerBounds(): HeaderBounds[] {
    const origin = this.visibleBox().left - this.host.scrollLeft;
    const bounds: HeaderBounds[] = [];
    for (const column of this.resolved()) {
      const rect = this.headerCellOf(column.id)?.getBoundingClientRect();
      if (rect) {
        bounds.push({ id: column.id, left: rect.left - origin, right: rect.right - origin });
      }
    }
    return bounds;
  }

  /**
   * The content x of the drop line: the anchor's edge on the side of the drop, kept inside the
   * header row so the line never widens what scrolls.
   */
  private lineAt(bounds: readonly HeaderBounds[], target: MoveTarget): number | null {
    const anchor = bounds.find((b) => b.id === target.anchorId);
    if (!anchor) {
      return null;
    }
    const leading = target.side === 'before';
    const edge = leading !== this.isRtl() ? anchor.left : anchor.right;
    const half = DROP_LINE_HALF * this.rootFontSize();
    const start = Math.min(...bounds.map((b) => b.left)) + half;
    const end = Math.max(...bounds.map((b) => b.right)) - half;
    return clamp(edge, start, end);
  }

  // ----- Resizing (#261, docs/designs/wj-grid-261-resizing.md § 4) -----

  /** The press on a resize handle under way, or null. */
  private get pressed(): Extract<Gesture, { kind: 'resize-press' }> | null {
    const gesture = this.gesture();
    return gesture.kind === 'resize-press' ? gesture : null;
  }

  /** Resize mode: the column and its width before the mode, to cancel (#261, § 4.1). */
  private get resizeMode(): Extract<Gesture, { kind: 'resize-mode' }> | null {
    const gesture = this.gesture();
    return gesture.kind === 'resize-mode' ? gesture : null;
  }

  /** A press on a resize handle: Pressed, then Dragging past the threshold, until it ends. */
  protected onHandlePointerDown(event: PointerEvent, columnId: string): void {
    // A finger resizes through the header menu (#265, D6): on a handle it only pans.
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.defaultPrevented ||
      event.pointerType === 'touch' ||
      this.pressed
    ) {
      return;
    }
    const column = this.resolved().find((c) => c.id === columnId);
    const handle = event.currentTarget as HTMLElement;
    if (!column) {
      return;
    }
    // A press on a handle in move mode only confirms the mode (§ 6).
    if (this.moveMode) {
      this.confirmMove();
      return;
    }
    // A press on a handle in resize mode confirms the mode first (§ 4.1); the host's own
    // pointerdown, which runs after this one, leaves handles alone.
    if (this.resizeMode) {
      this.confirmResize();
    }
    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone: the listeners below still end the gesture.
    }
    const move = (e: PointerEvent): void => this.onHandleMove(e);
    const up = (e: PointerEvent): void => this.onHandleUp(e);
    const cancel = (e: PointerEvent): void => this.onHandleCancel(e);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', cancel);
    handle.addEventListener('lostpointercapture', cancel);
    this.gesture.set({
      kind: 'resize-press',
      columnId,
      pointerId: event.pointerId,
      startX: event.clientX,
      original: this.currentWidth(column),
      handle,
      frame: 0,
      lastX: event.clientX,
      dragging: false,
      detach: () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', cancel);
        handle.removeEventListener('lostpointercapture', cancel);
      },
    });
  }

  private onHandleMove(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    press.lastX = event.clientX;
    if (!press.dragging) {
      if (Math.abs(event.clientX - press.startX) < DRAG_THRESHOLD) {
        return;
      }
      press.dragging = true;
      this.hideTooltip();
      this.draft.set({ columnId: press.columnId, width: press.original, inMode: false });
    }
    // One width per frame, from the latest pointer position.
    press.frame ||= requestAnimationFrame(() => {
      press.frame = 0;
      const width = this.widthAt(press.columnId, press.lastX);
      if (this.pressed === press && width !== null) {
        this.draft.set({ columnId: press.columnId, width, inMode: false });
      }
    });
  }

  private onHandleUp(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.release();
    if (press.dragging) {
      const width = this.widthAt(press.columnId, event.clientX) ?? press.original;
      this.commit(press.columnId, press.original, width);
      return;
    }
    // A click on the handle: resize mode, on the header that now holds focus.
    const index = this.resolved().findIndex((c) => c.id === press.columnId);
    if (index < 0) {
      return;
    }
    // The mode first, so the focus move does not open the tooltip.
    this.enterResizeMode(this.resolved()[index], press.original, false);
    this.active.set(this.activeAt({ row: 0, col: index }));
    this.headerCellOf(press.columnId)?.focus({ preventScroll: true });
  }

  /**
   * A double-click on a handle fits the column and confirms (§ 5, CUJ 3). Its clicks entered
   * resize mode, and the second confirmed the first: the entry announcement is dropped, so only
   * the fit is announced. Ignored when either press dragged.
   */
  protected onHandleDblClick(columnId: string): void {
    const column = this.resolved().find((c) => c.id === columnId);
    if (!column || this.pressed || this.lastPressDragged || this.previousPressDragged) {
      return;
    }
    const original =
      this.resizeMode?.columnId === columnId ? this.resizeMode.original : this.currentWidth(column);
    this.fitColumn(column, original, false);
  }

  /**
   * Fits a column and writes the width if it differs from `original` (§ 5; #265, Goal 8: the same
   * width as End in resize mode). Ends any gesture. `later` defers the announcement past a focus
   * move, which a screen reader reads first.
   */
  private fitColumn(column: WjGridResolvedColumn<T>, original: number, later: boolean): void {
    const width = this.fitWidth(column);
    if (width === null) {
      return;
    }
    if (width !== original) {
      this.widths.update((widths) => ({ ...widths, [column.id]: width }));
    }
    this.finishResize();
    this.say(() => this.intl.texts().widthFitted(column.header, this.share(width)), later);
  }

  /** Announces now, or after a pause when focus has just moved. */
  private say(text: () => string, later: boolean): void {
    if (later) {
      this.announceLater(text);
    } else {
      this.announce(text());
    }
  }

  /** A gesture taken away (pointercancel, lost capture): a drag ends without a write. */
  private onHandleCancel(event: PointerEvent): void {
    const press = this.pressed;
    if (press?.pointerId !== event.pointerId) {
      return;
    }
    this.release();
    if (press.dragging) {
      this.finishResize();
    }
  }

  /** Ends a press: its frame, its listeners and its pointer capture. */
  private release(): void {
    const press = this.pressed;
    if (!press) {
      return;
    }
    this.gesture.set(IDLE);
    this.previousPressDragged = this.lastPressDragged;
    this.lastPressDragged = press.dragging;
    cancelAnimationFrame(press.frame);
    press.detach();
    try {
      if (press.handle.hasPointerCapture(press.pointerId)) {
        press.handle.releasePointerCapture(press.pointerId);
      }
    } catch {
      // The handle is gone with its column.
    }
  }

  /** The width that puts a column's trailing edge at `clientX`, or null if it is not shown. */
  private widthAt(columnId: string, clientX: number): number | null {
    const column = this.resolved().find((c) => c.id === columnId);
    const header = this.headerCellOf(columnId);
    if (!column || !header) {
      return null;
    }
    return pointerWidth(
      clientX,
      header.getBoundingClientRect(),
      this.isRtl(),
      this.rootFontSize(),
      column.bounds,
    );
  }

  private enterResizeMode(column: WjGridResolvedColumn<T>, width: number, byKey: boolean): void {
    this.hideTooltip();
    // An open menu closes without moving focus (#265, § 5).
    this.menuColumn.set(null);
    this.gesture.set({ kind: 'resize-mode', columnId: column.id, original: width });
    this.draft.set({ columnId: column.id, width, inMode: true });
    // A click is followed by the focus move, which a screen reader reads first.
    this.say(
      () =>
        this.intl.texts().resizeStarted(column.header) +
        ' ' +
        this.intl.texts().columnWidth(column.header, this.share(width)),
      !byKey,
    );
  }

  /** A key in resize mode, through the key table (§ 4.3). */
  private onResizeKey(event: KeyboardEvent): void {
    const mode = this.resizeMode!;
    const draft = this.draft();
    const column = this.resolved().find((c) => c.id === mode.columnId);
    if (!column || draft?.columnId !== mode.columnId) {
      this.finishResize();
      return;
    }
    const result = applyResizeKey({ ...mode, draft: draft.width }, event, {
      rtl: this.isRtl(),
      bounds: column.bounds,
    });
    if (result.preventDefault) {
      event.preventDefault();
    }
    const texts = this.intl.texts();
    const header = column.header;
    const effect = result.effect;
    switch (effect.kind) {
      case 'step':
      case 'limit': {
        const width = result.state!.draft;
        this.draft.set({ columnId: column.id, width, inMode: true });
        if (effect.kind === 'step') {
          this.announceLater(() => texts.columnWidth(header, this.share(width)));
        } else {
          this.announce(
            effect.bound === 'min' ? texts.widthMinimum(header) : texts.widthMaximum(header),
          );
        }
        this.revealEdge(column.id);
        break;
      }
      case 'fit': {
        // A draft, as a step: Escape still restores the width the mode began with.
        const width = this.fitWidth(column);
        if (width !== null) {
          this.draft.set({ columnId: column.id, width, inMode: true });
          clearTimeout(this.announceTimer);
          this.announce(texts.widthFitted(header, this.share(width)));
          this.revealEdge(column.id);
        }
        break;
      }
      case 'reset':
        this.resetWidth(column);
        break;
      case 'confirm':
        this.confirmResize();
        break;
      case 'cancel':
        this.announce(texts.widthCancelled(header, this.share(mode.original)));
        this.finishResize();
        break;
    }
  }

  /** Ends resize mode, writing the shown width if it changed. */
  private confirmResize(): void {
    const mode = this.resizeMode;
    const draft = this.draft();
    if (!mode) {
      return;
    }
    if (draft?.columnId === mode.columnId) {
      this.commit(mode.columnId, mode.original, draft.width);
    } else {
      this.finishResize();
    }
  }

  /** Writes a finished resize to `widths`, once, and announces it; an unchanged width is silent. */
  private commit(columnId: string, original: number, width: number): void {
    if (width !== original) {
      this.widths.update((widths) => ({ ...widths, [columnId]: width }));
      this.announce(this.intl.texts().widthSet(this.headerOf(columnId), this.share(width)));
    }
    this.finishResize();
  }

  /** Removes a column's entry, so it goes back to its declared sizing. */
  private resetWidth(column: WjGridResolvedColumn<T>, later = false): void {
    const widths = this.widths();
    if (Object.hasOwn(widths, column.id)) {
      const rest = { ...widths };
      delete rest[column.id];
      this.widths.set(rest);
    }
    this.finishResize();
    this.say(() => this.intl.texts().widthReset(column.header), later);
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write
   * (#265, D12); entries of other ids stay, as the app may keep them for later.
   */
  private resetAllWidths(): void {
    const ids = this.columns()
      .filter((c) => c.resizable)
      .map((c) => c.id);
    const widths = this.widths();
    if (ids.some((id) => Object.hasOwn(widths, id))) {
      const rest = { ...widths };
      for (const id of ids) {
        delete rest[id];
      }
      this.widths.set(rest);
    }
    this.finishResize();
    this.say(() => this.intl.texts().widthsReset, true);
  }

  /** Leaves Pressed, Dragging and resize mode, showing `widths` again. */
  private finishResize(): void {
    clearTimeout(this.announceTimer);
    if (this.resizeMode) {
      this.gesture.set(IDLE);
    }
    this.placeClick = false;
    this.draft.set(null);
    // The tooltip was held back during the gesture: offer it again on the focused header.
    afterNextRender(
      () => {
        const focused = this.host.ownerDocument.activeElement;
        const cell = this.hasFocus ? this.ownCell(focused) : null;
        const truncated = cell === focused ? this.tooltipTarget(cell) : null;
        if (truncated && !this.draft()) {
          this.showTooltip(truncated, true);
        }
      },
      { injector: this.injector },
    );
  }

  /** Scrolls the grid sideways so the edge of the column in resize mode stays in view (§ 4.3). */
  private revealEdge(columnId: string): void {
    afterNextRender(
      {
        write: () => {
          const header = this.headerCellOf(columnId);
          if (!header) {
            return;
          }
          const box = this.host.getBoundingClientRect();
          const rect = header.getBoundingClientRect();
          const start = box.left + this.host.clientLeft;
          if (this.isRtl()) {
            const overflow = start - rect.left;
            if (overflow > 0) {
              this.host.scrollLeft -= overflow;
            }
          } else {
            const overflow = rect.right - (start + this.host.clientWidth);
            if (overflow > 0) {
              this.host.scrollLeft += overflow;
            }
          }
        },
      },
      { injector: this.injector },
    );
  }

  /**
   * The width a resizable column is shown at, in rem: its draft, else its usable `widths` entry
   * clamped to its bounds; null when neither applies.
   */
  private resizedWidth(column: WjGridResolvedColumn<T>): number | null {
    if (!column.source.resizable) {
      return null;
    }
    const draft = this.draft();
    if (draft?.columnId === column.id) {
      return draft.width;
    }
    const widths = this.widths();
    const entry: unknown = Object.hasOwn(widths, column.id) ? widths[column.id] : undefined;
    return usableWidth(entry) ? clampWidth(entry, column.bounds) : null;
  }

  /** A column's width now, in rem: its resized width, else its rendered one, clamped. */
  private currentWidth(column: WjGridResolvedColumn<T>): number {
    const resized = this.resizedWidth(column);
    if (resized !== null) {
      return resized;
    }
    const width = this.headerCellOf(column.id)?.getBoundingClientRect().width ?? 0;
    return clampWidth(width / this.rootFontSize(), column.bounds);
  }

  /**
   * The width that shows a column's header and rendered cells whole (§ 5): measured, rounded up,
   * then clamped to the bounds. Rows outside the rendered range are not measured.
   */
  private fitWidth(column: WjGridResolvedColumn<T>): number | null {
    const index = this.resolved().indexOf(column);
    const header = index < 0 ? null : this.cellAt(0, index);
    if (!header) {
      return null;
    }
    const cells = Array.from(
      this.host.querySelectorAll<HTMLElement>(`[data-wj-grid-cell][data-col="${index}"]`),
    ).filter((cell) => cell !== header && cell.closest('wj-grid') === this.host);
    const width = measureFit(header, cells, this.rootFontSize());
    return clamp(width, column.bounds.min, column.bounds.max);
  }

  /** A width as a fraction of the grid's visible width, for the announcements. */
  private share(rem: number): number {
    const width = this.host.clientWidth;
    return width > 0 ? (rem * this.rootFontSize()) / width : 0;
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
    if (this.draft() || this.moveMode || this.columnDrag()) {
      // No tooltip during a resize (it would cover the edge, § 6), a move or a column drag.
      return;
    }
    // Keyboard focus, and a tap (which also fired pointerover), show the tooltip at once.
    const truncated = this.tooltipTarget(cell);
    if (truncated) {
      this.showTooltip(truncated, true);
    } else if (this.tooltipCell) {
      this.hideTooltip();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const target = event.target as Element;
    if (this.tooltipCell) {
      this.hideTooltip();
    }
    // Decided after the render: a re-sort that moved the focused element has been refocused by
    // the effect by then, and a removed element is recovered by it.
    queueMicrotask(() => {
      const current = this.host.ownerDocument.activeElement;
      const mode = this.resizeMode;
      if (mode && current !== this.headerCellOf(mode.columnId)) {
        // Focus left the header in resize mode: the width shown is kept (§ 4.1).
        this.confirmResize();
      }
      if (this.moveMode && target.isConnected && this.ownCell(current)?.dataset['row'] !== '0') {
        // Focus left the header row in move mode: the order shown is kept (§ 6).
        this.confirmMove();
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

  protected onPointerOver(event: PointerEvent): void {
    if (this.tooltip().nativeElement.contains(event.target as Node)) {
      // The pointer moved onto the tooltip: it stays open.
      clearTimeout(this.hideTimer);
      return;
    }
    if (this.draft() || this.moveMode || this.columnDrag()) {
      return;
    }
    if (this.tooltipByFocus && this.tooltipCell) {
      // Keyboard first: a tooltip opened by focus stays on its cell, even when scrolling slides
      // another cell under a resting pointer (the browser then fires pointerover).
      return;
    }
    const cell = this.tooltipTarget(event.target);
    if (!cell) {
      return;
    }
    clearTimeout(this.hideTimer);
    if (cell === this.tooltipCell || cell === this.pendingTooltipCell) {
      return;
    }
    if (this.tooltipCell) {
      // Already open: follow the pointer to the next truncated cell at once.
      this.showTooltip(cell, false);
      return;
    }
    clearTimeout(this.showTimer);
    this.pendingTooltipCell = cell;
    this.showTimer = setTimeout(() => this.showTooltip(cell, false), TOOLTIP_SHOW_DELAY);
  }

  protected onPointerOut(event: PointerEvent): void {
    const to = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    const inside = (element: HTMLElement | null): boolean => !!to && !!element?.contains(to);
    if (inside(this.tooltip().nativeElement) || inside(this.tooltipCell)) {
      return;
    }
    if (inside(this.pendingTooltipCell)) {
      return;
    }
    clearTimeout(this.showTimer);
    this.pendingTooltipCell = null;
    if (this.tooltipCell && !this.tooltipByFocus) {
      // A delay, so the pointer can move onto the tooltip and keep it open.
      clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => this.hideTooltip(), TOOLTIP_HIDE_DELAY);
    }
  }

  /** A text cell (no template) or a header of this grid whose text is cut off, else null. */
  private tooltipTarget(target: EventTarget | null): HTMLElement | null {
    const cell = this.ownCell(target);
    if (!cell) {
      return null;
    }
    const header = cell.getAttribute('role') === 'columnheader';
    if (!header && this.resolved()[Number(cell.dataset['col'])]?.cell) {
      return null;
    }
    // A header's text sits in its own span, next to the sort indicator (#260): measure that.
    const text = header ? cell.querySelector<HTMLElement>('.header-text') : null;
    return isTruncated(text ?? cell) ? cell : null;
  }

  private showTooltip(cell: HTMLElement, byFocus: boolean): void {
    if (this.menuColumn() !== null) {
      // It would cover the menu or the header it belongs to (#265).
      return;
    }
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    this.pendingTooltipCell = null;
    const tip = this.tooltip().nativeElement;
    tip.textContent = cell.textContent?.trim() ?? '';
    if (!tip.matches(':popover-open')) {
      tip.showPopover();
    }
    this.tooltipCell = cell;
    this.tooltipByFocus = byFocus;
    this.positionTooltip();
    this.host.ownerDocument.addEventListener('keydown', this.onTooltipEscape, true);
  }

  private hideTooltip(): void {
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    this.pendingTooltipCell = null;
    this.tooltipCell = null;
    this.host.ownerDocument.removeEventListener('keydown', this.onTooltipEscape, true);
    const tip = this.tooltip().nativeElement;
    if (tip.matches(':popover-open')) {
      tip.hidePopover();
    }
  }

  private positionTooltip(): void {
    const cell = this.tooltipCell;
    if (!cell) {
      return;
    }
    const tip = this.tooltip().nativeElement;
    const page = this.host.ownerDocument.documentElement;
    const { top, left } = placeTooltip(
      cell.getBoundingClientRect(),
      { width: tip.offsetWidth, height: tip.offsetHeight },
      { width: page.clientWidth, height: page.clientHeight },
      4,
      this.isRtl(),
    );
    tip.style.top = top + 'px';
    tip.style.left = left + 'px';
  }

  private inView(cell: HTMLElement): boolean {
    const box = this.host.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    return (
      rect.bottom > box.top &&
      rect.top < box.bottom &&
      rect.right > box.left &&
      rect.left < box.right
    );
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
}
