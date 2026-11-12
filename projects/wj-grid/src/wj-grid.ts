import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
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
  signal,
  viewChild,
} from '@angular/core';

import {
  ActiveCell,
  GridPosition,
  RESERVED,
  nextCell,
  pageRows,
  recoverFocus,
} from './grid-navigation';
import { isTruncated, placeTooltip } from './grid-tooltip';
import { parkWidgets, reparkWidgets, unparkWidgets, widgetsOf } from './grid-widgets';
import { DEFAULT_MIN_WIDTH, WjGridResolvedColumn, resolveColumn } from './resolve-column';
import { SortColumn, sortColumn, sortRows } from './sort-rows';
import { visibleRange } from './visible-range';
import { WjGridAlign, WjGridColumn } from './wj-grid-column';
import { WjGridIntl } from './wj-grid-intl';
import { WjGridSortKey, applySortAction, effectiveKeys } from './wj-grid-sort';

/** How much room a row takes: the row height is fixed per density. */
export type WjGridDensity = 'compact' | 'comfortable' | 'spacious';

/** A CSS class, or several, or nothing. */
export type WjGridClass = string | string[] | null | undefined;

/** Row heights in rem; the header row too, unless a column sorts (HEADER_MIN_HEIGHT). */
const ROW_HEIGHT: Record<WjGridDensity, number> = {
  compact: 2,
  comfortable: 2.5,
  spacious: 3.5,
};

/** Joins the ids of hidden columns; a character no id is expected to contain. */
const HIDDEN_SEPARATOR = '\u0000';

/**
 * The least height of the header row when a column sorts, in rem: 48 px of cell at a 16 px root,
 * plus the row's 1 px bottom border, which sits inside its height (#260, D7).
 */
const HEADER_MIN_HEIGHT = 3.0625;

/** Appended to an announcement that repeats the previous one, so it is read again. */
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);

/** Per-grid ids for the elements that describe sortable headers. */
let nextGridId = 0;

/** The effective keys as one string, to compare two sorts by value. */
function sortSignature(keys: readonly WjGridSortKey[]): string {
  return keys.map((k) => `${k.columnId}:${k.direction}`).join(HIDDEN_SEPARATOR);
}

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

/** A rendered row: the item, its index in the data and its offset from the top of the body. */
interface RenderedRow<T> {
  row: T;
  index: number;
  /** In rem. */
  offset: number;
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
 * sortable header describes the keys to screen readers. Until the header menu (#265), sorting by
 * several columns needs a keyboard, and a primary key on a column hidden by `hideBelow` shows on
 * no header.
 *
 * States are content slots: project an element with `wjGridEmpty`, `wjGridLoading` or
 * `wjGridError` and the grid shows it when it applies. All three are created with the grid, shown
 * or not. `rowClass` and `cellClass` add classes you style from global styles; striping and hover
 * use component styles of low weight, so a class selector there wins (docs/analysis/10-wj-grid.md).
 */
@Component({
  selector: 'wj-grid',
  imports: [NgTemplateOutlet],
  templateUrl: './wj-grid.html',
  styleUrl: './wj-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // The scrolling box is never a Tab stop of its own (Chromium makes one of a scroll container
    // without tabbable content); focus on it is forwarded to the active cell.
    tabindex: '-1',
    '[class.striped]': 'striped()',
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
  },
})
export class WjGrid<T = unknown> {
  /** The columns, in display order. */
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

  private readonly intl = inject(WjGridIntl);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly scrollTop = signal(0);
  private readonly viewportHeight = signal(0);
  private readonly rootFontSize = signal(16);
  /** The host's border-box width in px, from the resize observer; 0 until measured. */
  private readonly hostWidth = signal(0);

  /** The grid's width in rem; unbounded until measured, so the first paint hides nothing. */
  private readonly widthRem = computed(() => {
    const width = this.hostWidth();
    return width > 0 ? width / this.rootFontSize() : Infinity;
  });

  /** The column that never hides: the row header, else the first column. */
  private readonly alwaysShown = computed(() => {
    const columns = this.columns();
    return (columns.find((c) => c.rowHeader) ?? columns[0])?.id;
  });

  /**
   * The ids of the hidden columns, as one string: equal by value, so a resize that crosses no
   * `hideBelow` stops here and nothing downstream runs again.
   */
  private readonly hiddenIds = computed(() => {
    const width = this.widthRem();
    const keep = this.alwaysShown();
    return this.columns()
      .filter((c) => c.id !== keep && width < (c.hideBelow ?? 0))
      .map((c) => c.id)
      .join(HIDDEN_SEPARATOR);
  });

  /** The columns shown at the grid's current width, in display order. */
  private readonly shownColumns = computed(() => {
    const ids = this.hiddenIds();
    const hidden = new Set(ids ? ids.split(HIDDEN_SEPARATOR) : []);
    return this.columns().filter((c) => !hidden.has(c.id));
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

  /** A column sorts: the header is tall enough for a finger (D7); hidden columns count too. */
  protected readonly anySortable = computed(() => this.sortableIds().size > 0);

  /** Per-grid id prefix for the descriptions of sortable headers. */
  protected readonly gridId = `wj-grid-${nextGridId++}`;

  /** The last sort made from the header, read by the live region; never cleared. */
  protected readonly announcement = signal('');

  private readonly keys = computed(() => this.items().map((row) => this.rowKey(row)));

  // Deliberately not signals: nothing renders from them.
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

  /** One tooltip per grid: the full text of a truncated cell or header (§ 4 of the design). */
  private readonly tooltip = viewChild.required<ElementRef<HTMLElement>>('tooltip');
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

  /** The row height in rem. */
  protected readonly rowHeight = computed(() => ROW_HEIGHT[this.density()]);

  /** The header row's height in rem: the row height, and at least 48 px when a column sorts. */
  protected readonly headerHeight = computed(() =>
    this.anySortable() ? Math.max(this.rowHeight(), HEADER_MIN_HEIGHT) : this.rowHeight(),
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

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  protected readonly tableMinWidth = computed(() =>
    this.shownColumns().reduce((sum, c) => sum + (c.width ?? c.minWidth ?? DEFAULT_MIN_WIDTH), 0),
  );

  constructor() {
    afterNextRender(() => {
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
          this.measure();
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

    this.destroyRef.onDestroy(() => this.hideTooltip());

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
    if (active.mode === 'interaction') {
      this.onInteractionKey(event, cell);
      return;
    }
    // In navigation mode a key typed into a widget inside the cell stays with the widget.
    if (event.target !== cell) {
      return;
    }
    const noCommand = !event.ctrlKey && !event.metaKey && !event.altKey;
    // Enter on a sortable header sorts, from the active cell (it may be ahead of DOM focus);
    // Shift adds a key. A held Enter sorts once (#260, § 4).
    const header = active.row === 0 ? this.resolved()[active.col] : undefined;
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
        rtl: getComputedStyle(this.host).direction === 'rtl',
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

  /** The cell a press started on, so a drag that ends on a header does not sort it (#260, § 4). */
  private pressedCell: HTMLElement | null = null;

  protected onPointerDown(event: PointerEvent): void {
    this.pressedCell = this.ownCell(event.target);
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
    const isSortable = (id: string): boolean => sortable.has(id);
    const next = applySortAction(this.sort(), columnId, additive, isSortable);
    this.sort.set(next);
    const texts = this.intl.texts();
    const headers = new Map(this.columns().map((c) => [c.id, c.header]));
    const keys = effectiveKeys(next, isSortable).map((key) => ({
      header: headers.get(key.columnId) ?? key.columnId,
      direction: key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
    }));
    const text = keys.length > 0 ? texts.sortedBy(keys) : texts.notSorted;
    // The same words twice in a row would not be read again: a trailing no-break space toggles.
    this.announcement.update((previous) => (previous === text ? `${text}${NO_BREAK_SPACE}` : text));
  }

  /** The hint every sortable header is described by. */
  protected readonly sortHint = computed(() => this.intl.texts().sortHint);

  /** A header cell is a flex row (text and sort indicator): its alignment as `justify-content`. */
  protected justifyOf(align: WjGridAlign): string {
    if (align === 'center') {
      return 'center';
    }
    return align === 'end' ? 'flex-end' : 'flex-start';
  }

  /** `aria-sort` of a header: only the primary key's (WAI-ARIA, one header at a time). */
  protected ariaSortOf(columnId: string): string | null {
    const state = this.sortState().get(columnId);
    if (state?.position !== 1) {
      return null;
    }
    return state.direction === 'asc' ? 'ascending' : 'descending';
  }

  /** The description ids of a sortable header: the shared hint, and its position if secondary. */
  protected describedBy(columnId: string): string {
    const position = this.sortState().get(columnId)?.position ?? 0;
    const hint = `${this.gridId}-sort-hint`;
    return position > 1 ? `${hint} ${this.gridId}-sort-${columnId}` : hint;
  }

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
    this.showTimer = setTimeout(() => this.showTooltip(cell, false), 500);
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
      this.hideTimer = setTimeout(() => this.hideTooltip(), 300);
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
      getComputedStyle(this.host).direction === 'rtl',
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
    afterNextRender(() => {
      if (!this.ariaLabel() && !this.ariaLabelledby()) {
        console.warn('wj-grid: the grid has no accessible name; set ariaLabel or ariaLabelledby.');
      }
      const keep = this.columns().find((c) => c.id === this.alwaysShown());
      if (keep?.hideBelow !== undefined) {
        console.warn(
          `wj-grid: column "${keep.id}" never hides (it is the row header, or the first column); ` +
            'its hideBelow is ignored.',
        );
      }
    });
  }
}
