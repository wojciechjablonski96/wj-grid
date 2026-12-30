import { DestroyRef, Signal, computed, linkedSignal } from '@angular/core';
import type { ActivateOptions, FocusCommands, Reveal } from '../../core/contracts/focus-commands';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { HeaderPlan } from '../../core/logic/column-groups';
import { findFocused, focusAfterInput } from '../../core/logic/focus-target';
import {
  ActiveCell,
  CellFocus,
  DetailFocus,
  FilterFocus,
  GridDims,
  GridPosition,
  GroupFocus,
  HomeColumn,
  KeyMods,
  RESERVED,
  RowKeys,
  countsOf,
  recoverFocus,
  rowOfFocus,
} from '../../core/logic/grid-navigation';
import {
  FilterPosition,
  filterFocusAt,
  nextFilterCell,
  recoverFilterFocus,
} from '../../core/logic/filter-navigation';
import {
  type DetailPosition,
  detailUnder,
  masterCellOf,
  nextDetailCell,
} from '../../core/logic/detail-navigation';
import {
  GroupPosition,
  focusOnFragment,
  nextGroupCell,
  recoverGroupFocus,
} from '../../core/logic/group-navigation';
import {
  isDetail,
  isOnSelector,
  markWidgets,
  parkWidgets,
  reparkWidgets,
  unparkWidgets,
  widgetsOf,
} from '../../core/logic/grid-widgets';
import type { FocusPort } from '../../core/contracts/focus-port';
import { hasAnyModifier, hasCtrlMetaOrAlt, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import { lastRow } from '../../core/logic/row-sections';
import type { WjGridLayout } from '../../core/model/wj-grid-layout';
import { isInSpan, nextCellOver } from '../../core/logic/column-spans';
import { scrollToNearest } from '../../core/logic/scroll-to-nearest';
import { focusedFrom } from '../../core/logic/shadow-root';
import { wrapIndex } from '../../core/logic/wrap-index';

/** How the next render scrolls the active cell into view, or one value of a card (#882, D7). */
interface PendingReveal {
  readonly to: Reveal;
  readonly columnId: string | null;
}

/**
 * The active cell (the single Tab stop) and DOM focus inside the grid: which cell is active and in
 * which mode, whether the grid holds focus, the open cell of interaction mode and its widgets, and
 * the reveal the next render does. The only writer of that state (ADR-0007); the other features
 * call its commands.
 */
export class GridFocus<T> implements KeyHandler, FocusCommands {
  /** The user has moved or focused a cell (keys, click, Tab entry). */
  private moved = false;

  /** The grid holds DOM focus, or held it when its focused element was removed. */
  private hasFocus = false;

  /** The state cell of the cards had focus: the cards take it back when they return (#328). */
  private stateHadFocus = false;

  /** How `sync()` must reveal the active cell after it moved. */
  private revealPending: PendingReveal | null = null;

  /** The cell whose widgets are back in the Tab order (interaction mode). */
  private openCell: HTMLElement | null = null;

  /** The element in a cell that last received focus, to restore it after a re-sort. */
  private lastFocused: HTMLElement | null = null;

  /** The cell last pressed with the mouse, until the focus goes to another one. */
  private pressed: HTMLElement | null = null;

  /** Focus came from a stuck row to the data, which the browser may have left covered (#789, D8). */
  private cameFromStuckRow = false;

  private readonly current = linkedSignal<FocusSource, ActiveCell | null>({
    source: () => ({
      keys: this.port.rowKeys(),
      ids: this.shownIds(),
      plan: this.port.columnModel.headerPlan(),
      layout: this.port.layout(),
      home: this.port.homeColumn() ?? undefined,
      filterRow: this.port.filterRow(),
      openDetails: this.port.openDetails(),
    }),
    computation: (source, previous) => {
      const parked = previous !== undefined && lastRow(countsOf(previous.source.keys)) === 0;
      return this.recover(previous?.value ?? null, source, parked);
    },
  });

  /**
   * The active cell. Recovered in the same computation as the data, so the template never reads
   * a stale position.
   */
  readonly active: Signal<ActiveCell | null> = this.current.asReadonly();

  /** Whether the active cell stays in view as the data scroll; the state cell of the cards does not. */
  readonly isInStuckRow: Signal<boolean> = computed(() => {
    const active = this.current();
    return active !== null && !this.showsStateCell() && this.port.inStuckRow(activeRow(active));
  });

  constructor(private readonly port: FocusPort<T>) {}

  /**
   * Makes the cell at `position` active, in navigation mode. Writes, in this order, the focus
   * claim, `moved`, the reveal, then the cell, so `sync()` sees all three. Always a new object,
   * so `sync()` runs and reveals the cell even when it did not move. A `reveal` left out keeps a
   * pending one.
   */
  activate(position: GridPosition, options: ActivateOptions = {}): void {
    this.applyOptions(options);
    this.current.set(this.port.activeAt(position));
  }

  /** Makes a group cell active, as {@link activate} does a cell. */
  activateGroup(groupId: string, originColumnId: string, options: ActivateOptions = {}): void {
    this.applyOptions(options);
    this.current.set({ kind: 'group', groupId, originColumnId, mode: 'navigation' });
  }

  /** Makes a cell of the filter row active, as {@link activate} does a cell (#273). */
  activateFilter(columnId: string, options: ActivateOptions = {}): void {
    this.applyOptions(options);
    const ids = this.shownIds();
    this.current.set(filterFocusAt(Math.max(0, ids.indexOf(columnId)), ids));
  }

  /** Makes the detail of a row active, as {@link activate} does a cell (#287). */
  activateDetail(master: GridPosition, options: ActivateOptions = {}): void {
    this.applyOptions(options);
    this.current.set(this.detailAt(master));
  }

  private detailAt(master: GridPosition): DetailFocus {
    return detailUnder(this.port.activeAt(master));
  }

  private applyOptions(options: ActivateOptions): void {
    if (options.claimFocus) {
      this.hasFocus = true;
    }
    if (options.moved) {
      this.moved = true;
    }
    if (options.reveal !== undefined) {
      const { reveal, revealedColumn = null } = options;
      this.revealPending = reveal && { to: reveal, columnId: revealedColumn };
    }
  }

  /**
   * The active cell after the rows, the shown columns or the header plan changed. A group cell
   * whose group has no shown column left goes to its origin column's leaf header, a filter cell
   * whose row went to its column's. `parked` tells
   * that there were no rows until now (#328, D8).
   */
  private recover(
    active: ActiveCell | null,
    source: FocusSource,
    parked: boolean,
  ): ActiveCell | null {
    const { keys, ids, plan, layout, home, filterRow, openDetails } = source;
    const recoverCell = (cell: CellFocus | null) =>
      recoverFocus(cell, keys, ids, this.moved, { layout, home, parked });
    switch (active?.kind) {
      case 'group':
        return (
          recoverGroupFocus(active, plan, ids, layout) ??
          recoverCell(leafHeaderOf(active.originColumnId, ids))
        );
      case 'filter':
        return (
          recoverFilterFocus(active, ids, filterRow) ??
          recoverCell(leafHeaderOf(active.columnId, ids))
        );
      case 'detail':
        return recoverDetail(active, recoverCell, openDetails);
      case 'cell':
      case undefined:
        return recoverCell(active);
    }
  }

  private isCards(): boolean {
    return this.port.layout() === 'cards';
  }

  /** Card layout without cards: the state cell stands in for them (#328, D8). */
  private showsStateCell(): boolean {
    return this.isCards() && this.port.state() !== 'rows';
  }

  /** The element DOM focus belongs on; null while the active cell is not rendered. */
  focusTarget(): HTMLElement | null {
    if (this.showsStateCell()) {
      return this.port.stateCell();
    }
    const active = this.current();
    if (active === null) {
      return null;
    }
    switch (active.kind) {
      case 'group':
        return this.port.groupCellAt(active.groupId, active.originColumnId);
      case 'filter':
        return this.port.filterCellOf(active.columnId);
      case 'detail':
        return this.port.detailCellAt(active.row);
      case 'cell':
        return this.port.cellAt(active.row, active.column);
    }
  }

  /**
   * Moves DOM focus to the active cell, or to what stands for it, from an element outside the grid
   * that goes away (#606). Nothing scrolls.
   */
  focusActiveCell(): void {
    const active = this.current();
    const target = this.focusTarget() ?? (active && this.standInHeader(active));
    target?.focus({ preventScroll: true });
  }

  /** The header cell that stands for an active cell whose row is not drawn. */
  private standInHeader(active: ActiveCell): HTMLElement | null {
    const onRow = rowOfFocus(active);
    return onRow ? this.port.cellAt(0, onRow.column) : null;
  }

  private shownIds(): readonly string[] {
    return this.port.columnModel.resolved().map((column) => column.id);
  }

  /** The grid takes DOM focus back on the next `sync()` (focus was in a menu that closes). */
  reclaim(): void {
    this.hasFocus = true;
  }

  /** The grid holds DOM focus, or held it when its focused element was removed. */
  holds(): boolean {
    return this.hasFocus;
  }

  /** Gives the cell's widgets their Tab order back and switches to interaction mode. */
  openCellAt(cell: HTMLElement): void {
    if (this.openCell && this.openCell !== cell) {
      reparkWidgets(this.openCell);
    }
    unparkWidgets(cell);
    this.openCell = cell;
    this.current.set({ ...this.focusOf(cell), mode: 'interaction' });
  }

  /** The focus of a leaf header, a body cell, a filter cell or a detail, from its element. */
  private focusOf(cell: HTMLElement): CellFocus | FilterFocus | DetailFocus {
    if (isDetail(cell)) {
      return this.detailAt(this.masterOf(cell));
    }
    const columnId = filterColumnOf(cell);
    if (columnId === undefined) {
      return this.port.activeAt(this.positionOn(cell));
    }
    const ids = this.shownIds();
    return filterFocusAt(ids.indexOf(columnId), ids);
  }

  /** The place of a cell; the column of the focus, when that is on it, may be a covered one (#288). */
  private positionOn(cell: HTMLElement): GridPosition {
    const position = this.positionOf(cell);
    const active = this.current();
    const column = rowOfFocus(active)?.column;
    return this.isActive(position, active) && column !== undefined
      ? { ...position, column }
      : position;
  }

  /** The master of a detail, in the column of the last active cell: it has none of its own. */
  private masterOf(detail: HTMLElement): GridPosition {
    return { row: Number(detail.dataset['row']), column: this.lastColumn() };
  }

  private lastColumn(): number {
    return rowOfFocus(this.current())?.column ?? 0;
  }

  /** Where a cell is; one without a column, of a full-width row, is in the last one (#288, D10). */
  private positionOf({ dataset }: HTMLElement): GridPosition {
    const column = dataset['col'];
    return {
      row: Number(dataset['row']),
      column: column === undefined ? this.lastColumn() : Number(column),
    };
  }

  /** Parks the open cell's widgets again and switches back to navigation mode. */
  closeCell(): void {
    if (this.openCell?.isConnected) {
      reparkWidgets(this.openCell);
    }
    this.openCell = null;
    const active = this.current();
    if (active?.mode === 'interaction') {
      this.current.set({ ...active, mode: 'navigation' });
    }
  }

  /**
   * Widgets in cells leave the Tab order as soon as they are in the DOM: with new rows, and with
   * content a cell template renders later (@if, @defer, async data), and with cells a sideways
   * scroll renders (#267). Only the added nodes are searched, so a scroll costs no more than the
   * cells it adds. Called once, after the first render; stops on destroy. It also finds the focus
   * of a removed widget.
   */
  observeWidgets(): void {
    const host = this.port.host;
    parkWidgets(host, host);
    const widgets = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof Element && this.isInEnteredDetail(node)) {
            markWidgets(node, host);
          } else if (node instanceof Element) {
            parkWidgets(node, host);
          }
        });
      }
      this.recoverRemovedFocus();
    });
    widgets.observe(host, { childList: true, subtree: true });
    this.port.injector.get(DestroyRef).onDestroy(() => widgets.disconnect());
  }

  /** WebKit fires no `focusout` for a focused element that is removed: no render would follow (#789, D7). */
  private recoverRemovedFocus(): void {
    const wasRemoved = this.hasFocus && this.lastFocused?.isConnected === false;
    if (wasRemoved && this.isFocusLost(focusedFrom(this.port.host))) {
      this.sync();
    }
  }

  private isFocusLost(focused: Element | null): boolean {
    return focused === null || focused === this.port.host.ownerDocument.body;
  }

  /** Tab in a detail is the browser's, so a control that comes late must stay in its order (#287). */
  private isInEnteredDetail(node: Element): boolean {
    const open = this.openCell;
    return open !== null && isDetail(open) && open.contains(node);
  }

  /**
   * Interaction mode: Tab and Shift+Tab cycle through the cell's widgets, wrapping (focus stays
   * in the cell on purpose); Escape or F2 go back to the cell. Every other key is the content's. In a
   * detail only Escape is the grid's (#287, D7).
   */
  onInteractionKey(event: KeyboardEvent, cell: HTMLElement): void {
    if (cell !== this.openCell) {
      return;
    }
    if (isDetail(cell) && event.key !== 'Escape') {
      return;
    }
    if (event.key === 'Tab' && !hasCtrlMetaOrAlt(event)) {
      this.cycleWidgets(event, cell);
    } else if (event.key === 'Escape' || event.key === 'F2') {
      event.preventDefault();
      this.closeCellAndFocus(cell);
    }
  }

  /**
   * Tab to the next widget, Shift+Tab to the previous one, wrapping; a cell without any lets Tab go.
   * The controls of the filter row are one ring: filling several is what it is for (#273, D16).
   */
  private cycleWidgets(event: KeyboardEvent, cell: HTMLElement): void {
    const widgets = filterColumnOf(cell) === undefined ? widgetsOf(cell) : this.filterControls();
    if (widgets.length === 0) {
      return;
    }
    event.preventDefault();
    const step = event.shiftKey ? -1 : 1;
    const focused = widgets.findIndex((widget) => widget.contains(event.target as Node));
    // From outside every widget, Tab goes to the first one and Shift+Tab to the last one.
    const from = focused < 0 && step < 0 ? 0 : focused;
    this.focusWidget(widgets[wrapIndex(from + step, widgets.length)], activeRow(this.current()));
  }

  private filterControls(): HTMLElement[] {
    return this.shownIds().flatMap((id) => {
      const cell = this.port.filterCellOf(id);
      return cell ? widgetsOf(cell) : [];
    });
  }

  /**
   * Focuses a widget of the active cell. In a stuck row the browser's own scroll is held back, as
   * it may move the data by the scroll padding, and the widget is revealed sideways only (D9).
   */
  private focusWidget(widget: HTMLElement, row: number): void {
    if (this.port.inStuckRow(row)) {
      widget.focus({ preventScroll: true });
      this.revealCell(widget, 'nearest', row);
    } else {
      widget.focus();
    }
  }

  private closeCellAndFocus(cell: HTMLElement): void {
    this.closeCell();
    cell.focus({ preventScroll: true });
  }

  /**
   * A key in navigation mode, last of the router's handlers: Enter or F2 go into the active
   * cell's widgets (a cell without any ignores the key); other keys move the active cell.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.current();
    if (!active) {
      return 'pass';
    }
    if (!hasAnyModifier(event) && (event.key === 'Enter' || event.key === 'F2')) {
      this.openActiveCell(event, active);
      return 'stop';
    }
    if (active.kind === 'detail' && this.scrollsDetail(event)) {
      event.preventDefault();
      return 'stop';
    }
    return this.moveActiveCell(event, active);
  }

  /** Up, Down and the Page keys show the rest of a tall detail before they leave it (#287, D5). */
  private scrollsDetail(event: KeyboardEvent): boolean {
    const direction = SCROLL_KEYS.get(event.key);
    const cell = this.focusTarget();
    if (direction === undefined || hasAnyModifier(event) || cell === null) {
      return false;
    }
    return this.port.scrollDetail(cell, direction);
  }

  /** Into the widgets of the active cell; a cell without any, and a group cell, ignore the key. */
  private openActiveCell(event: KeyboardEvent, active: ActiveCell): void {
    if (active.kind === 'group') {
      return;
    }
    // From the active cell, which may be ahead of DOM focus when keys come fast. Until the render
    // that brings a newly active column in, it is not in the DOM: the key does nothing (#267, § 7).
    const target =
      active.kind === 'cell' ? this.port.cellAt(active.row, active.column) : this.focusTarget();
    if (target === null) {
      return;
    }
    const widgets = widgetsOf(target);
    if (widgets.length > 0) {
      event.preventDefault();
      this.openCellAt(target);
      if (active.kind === 'cell') {
        // The app's widgets have no scroll margin: their cell has, for what covers the rows (#285).
        this.revealCell(target, 'nearest', active.row);
      }
      this.focusWidget(widgets[0], activeRow(active));
    }
  }

  /** The cell the key moves to; Ctrl+Home and Ctrl+End also show the top or the end of the data. */
  private moveActiveCell(event: KeyboardEvent, active: ActiveCell): KeyOutcome {
    const rows = this.port.state() === 'rows';
    // From the active cell, not the focused element: keys pressed faster than the grid renders
    // (key repeat) each move on from the previous one. Without rows, focus is on the header.
    const onRow = rowOfFocus(active);
    const from: ActiveCell =
      onRow && !rows ? { ...onRow, kind: 'cell', row: 0, place: { section: 'header' } } : active;
    const mods = {
      ctrl: event.ctrlKey,
      meta: event.metaKey,
      shift: event.shiftKey,
      alt: event.altKey,
    };
    const result = this.nextPosition(from, event.key, mods, {
      rowCount: rows ? lastRow(countsOf(this.port.rowKeys())) : 0,
      firstRow: this.isCards() ? 1 : 0,
      columnCount: this.isCards() ? 1 : this.port.columnModel.resolved().length,
      pageTarget: (row, direction) => this.port.pageTarget(row, direction),
      rtl: this.port.isRtl(),
    });
    if (result === null) {
      return 'pass';
    }
    event.preventDefault();
    if (result !== RESERVED) {
      const options: ActivateOptions = { reveal: revealFor(event, rows), moved: true };
      if ('detailRow' in result) {
        this.activateDetail({ row: result.detailRow, column: result.column }, options);
      } else if ('filterColumn' in result) {
        this.activateFilter(this.shownIds()[result.filterColumn], options);
      } else if ('groupId' in result) {
        this.activateGroup(result.groupId, result.originColumnId, options);
      } else {
        this.activate(result, options);
      }
    }
    return 'stop';
  }

  /**
   * Details first (#287), then the filter row, then group cells (they depend on the header plan), then the cells of `nextCell`. Cards are
   * one column without group cells: the table column of the focus stays aside (#328, D10).
   */
  private nextPosition(
    from: ActiveCell,
    key: string,
    mods: KeyMods,
    dims: GridDims,
  ): DetailPosition | FilterPosition | GroupPosition | GridPosition | typeof RESERVED | null {
    const toDetail = nextDetailCell(from, key, mods, {
      rowCount: dims.rowCount,
      hasDetail: (row) => this.port.hasOpenDetail(row),
    });
    if (toDetail !== null) {
      return toDetail;
    }
    if (from.kind === 'detail') {
      return this.nextPosition(masterCellOf(from), key, mods, dims);
    }
    if (this.isCards()) {
      return this.nextCell({ row: activeRow(from), column: 0 }, key, mods, dims);
    }
    const filterCell = this.port.filterRow() ? nextFilterCell(from, key, mods, dims) : null;
    if (filterCell !== null) {
      return filterCell;
    }
    // A key the filter row has no rule for does what it does on the leaf header above.
    const cell = from.kind === 'filter' ? leafHeaderOf(from.columnId, this.shownIds()) : from;
    const plan = this.port.columnModel.headerPlan();
    const grouped = nextGroupCell(cell, key, mods, plan, this.shownIds(), dims);
    if (grouped !== null || cell.kind === 'group') {
      return grouped;
    }
    return this.nextCell({ row: cell.row, column: cell.column }, key, mods, dims);
  }

  private nextCell(from: GridPosition, key: string, mods: KeyMods, dims: GridDims) {
    return nextCellOver(from, key, mods, dims, (row, column) => this.port.spanAt(row, column));
  }

  /** Before the focus that the press gives. */
  onMouseDown(event: MouseEvent): void {
    this.pressed = this.port.ownFocusTarget(event.target);
  }

  onFocusIn(event: FocusEvent): void {
    const isPressed =
      this.pressed !== null && this.port.ownFocusTarget(event.target) === this.pressed;
    if (!isPressed) {
      this.pressed = null;
    }
    const wasInStuckRow = this.isInStuckRow();
    this.takeFocus(event);
    // What is pressed stays under the mouse, or the release would miss it.
    if (wasInStuckRow && !this.isInStuckRow() && !isPressed) {
      this.cameFromStuckRow = true;
    }
  }

  private takeFocus(event: FocusEvent): void {
    if (event.target === this.port.host) {
      this.focusTarget()?.focus({ preventScroll: true });
      return;
    }
    if (event.target === this.port.stateCell()) {
      this.hasFocus = true;
      this.stateHadFocus = true;
      return;
    }
    const cell = this.port.ownFocusTarget(event.target);
    if (!this.current() || !cell) {
      return;
    }
    if (isOnSelector(event.target) && !isDetail(cell)) {
      // A screen reader may focus the checkbox: the keys work from its cell (#275, D6). One of a
      // grid in a detail is for that grid.
      cell.focus({ preventScroll: true });
      return;
    }
    this.noteCellFocus(event.target as HTMLElement);
    if (event.target !== cell) {
      // A click on a widget, or the app focusing one: interaction mode in that cell.
      if (cell !== this.openCell && !isGroupCell(cell)) {
        this.openCellAt(cell);
      }
      return;
    }
    if (this.openCell) {
      this.closeCell();
    }
    this.activateFocusedCell(cell);
    this.updateTooltip(cell);
  }

  private noteCellFocus(focused: HTMLElement): void {
    this.hasFocus = true;
    this.moved = true;
    this.lastFocused = focused;
  }

  /** A cell or group cell focused by a click or by the app becomes the active cell. */
  private activateFocusedCell(cell: HTMLElement): void {
    const active = this.current();
    const key = cell.dataset['wjGridGroup'];
    // The header of the table that is about to turn into cards: a menu that closes gives it focus.
    const filterColumn = filterColumnOf(cell);
    const isInHeader =
      key !== undefined || filterColumn !== undefined || cell.dataset['row'] === '0';
    if (this.isCards() && isInHeader) {
      return;
    }
    if (filterColumn !== undefined) {
      if (active?.kind !== 'filter' || active.columnId !== filterColumn) {
        this.current.set(this.focusOf(cell));
      }
      return;
    }
    if (isDetail(cell)) {
      const isSame = active?.kind === 'detail' && active.row === Number(cell.dataset['row']);
      if (!isSame) {
        this.current.set(this.focusOf(cell));
      }
      return;
    }
    if (key !== undefined) {
      const plan = this.port.columnModel.headerPlan();
      const group = focusOnFragment(key, active, plan, this.shownIds());
      if (group && !isSameGroup(group, active)) {
        this.current.set(group);
      }
      return;
    }
    const position = this.positionOf(cell);
    if (!this.isActive(position, active)) {
      this.current.set(this.port.activeAt(position));
    }
  }

  /**
   * The active cell is the one drawn at `position`, also in a column that it covers (#288). A card is
   * the active one whatever its table column.
   */
  private isActive({ row, column }: GridPosition, active: ActiveCell | null): boolean {
    if (active?.kind !== 'cell' || row !== active.row) {
      return false;
    }
    return this.isCards() || isInSpan(this.port.spanAt(row, column), active.column);
  }

  /** What the focused cell says changed; a tooltip the pointer reads elsewhere stays. */
  refreshTooltip(): void {
    const cell = this.focusTarget();
    const hasFocus = cell !== null && cell === focusedFrom(cell);
    if (hasFocus && !this.port.cellTooltip.isOpenElsewhere(cell)) {
      this.updateTooltip(cell);
    }
  }

  /** Keyboard focus, and a tap (which also fired pointerover), show the tooltip at once. */
  private updateTooltip(cell: HTMLElement): void {
    if (this.port.gestures.tooltipSuppressed()) {
      // No tooltip during a resize (it would cover the edge), a move or a column drag.
      return;
    }
    const tooltip = this.port.cellTooltip;
    const target = tooltip.tooltipTarget(cell);
    if (target) {
      tooltip.showTooltip(target, 'focus');
    } else {
      tooltip.hideIfOpen();
    }
  }

  onFocusOut(event: FocusEvent): void {
    const target = event.target as Element;
    const next = event.relatedTarget;
    this.port.cellTooltip.hideIfOpen();
    // Decided after the render: a re-sort that moved the focused element has been refocused by
    // sync() by then, and a removed element is recovered by it.
    queueMicrotask(() => {
      const current = findFocused(this.port.host, next);
      // Resize mode keeps the width shown, move mode the order shown.
      this.port.gestures.current()?.onFocusLeft(current, target.isConnected);
      this.onFocusLeft(current, target.isConnected);
    });
  }

  /**
   * Moves DOM focus to the active cell when the grid holds focus, or to the header cell of its
   * column when its row is not rendered (error, loading), then reveals it after a key. Cards
   * without rows give it to the state cell. Run by the component's `afterRenderEffect`.
   */
  sync(): void {
    if (this.showsStateCell()) {
      this.syncStateCell();
      return;
    }
    const active = this.current();
    if (!active) {
      return;
    }
    const cell = this.focusTarget();
    // A group cell is in the header block; so is the header cell that stands for a row not drawn.
    const row = cell === null ? 0 : activeRow(active);
    const target = cell ?? this.standInHeader(active);
    if (!target) {
      return;
    }
    this.returnFromStateCell();
    // In this order: restoreFocus reads the open cell that closeStaleOpenCell may have closed.
    this.closeStaleOpenCell(target, active);
    if (this.hasFocus) {
      this.restoreFocus(target);
    }
    const reveal = this.revealPending;
    const cameFromStuckRow = this.cameFromStuckRow;
    this.revealPending = null;
    this.cameFromStuckRow = false;
    if (reveal) {
      this.revealCell(this.revealedValue(row, reveal) ?? target, reveal.to, row);
    } else if (cameFromStuckRow) {
      // A detail may be taller than the grid: what got the focus in it, not its start.
      const focused = this.lastFocused;
      this.revealCell(focused && target.contains(focused) ? focused : target, 'nearest', row);
    }
  }

  private revealedValue(row: number, { columnId }: PendingReveal): HTMLElement | null {
    return columnId === null ? null : this.port.valueElement(row, columnId);
  }

  /**
   * The cards are gone (#328, D8): nothing is open or waits to be revealed, and focus the grid
   * held moves to the state cell instead of falling to the page.
   */
  private syncStateCell(): void {
    this.closeCell();
    this.revealPending = null;
    this.cameFromStuckRow = false;
    const target = this.focusTarget();
    if (!this.hasFocus || target === null) {
      return;
    }
    this.stateHadFocus = true;
    this.restoreFocus(target);
  }

  /** The rows are back: the scroll went to the top with the state cell, so the cell is shown. */
  private returnFromStateCell(): void {
    if (this.stateHadFocus && this.hasFocus) {
      this.revealPending ??= { to: 'nearest', columnId: null };
    }
    this.stateHadFocus = false;
  }

  /** The data moved the active cell elsewhere (or switched the mode back): park the old one. */
  private closeStaleOpenCell(target: HTMLElement, active: ActiveCell): void {
    const open = this.openCell;
    if (open && (open !== target || active.mode !== 'interaction' || !open.isConnected)) {
      this.closeCell();
    }
  }

  /** The render is over: what is still lost is this grid's to find. */
  private restoreAfterRender(target: HTMLElement): void {
    if (this.hasFocus && this.openCell === target && target.isConnected) {
      this.restoreFocus(target, true);
    }
  }

  private restoreFocus(target: HTMLElement, isRenderOver = false): void {
    const current = focusedFrom(this.port.host);
    const lost = this.isFocusLost(current);
    const isKey = this.port.isLastInputKey();
    const last = this.lastFocused;
    // A re-sort moved the row with focus inside a widget.
    const shouldRefocusLastWidget =
      lost &&
      this.openCell === target &&
      last !== null &&
      last.isConnected &&
      target.contains(last);
    // A template re-created under the focus.
    const shouldFocusTarget =
      lost || (this.port.ownFocusTarget(current) !== null && !target.contains(current));
    // What was only moved with its row gets the focus back below, at once. What is gone may be of
    // a grid in the detail, which finds its focus itself, later in this render (#287, D8).
    const isGone = lost && last !== null && !last.isConnected;
    const isInDetail = this.openCell === target && isDetail(target);
    const isLeftToInnerGrid =
      isGone && isInDetail && !isRenderOver && target.querySelector('wj-grid') !== null;
    // Focus went elsewhere on the page.
    const hasFocusLeftTarget = !target.contains(current);
    if (isLeftToInnerGrid) {
      queueMicrotask(() => this.restoreAfterRender(target));
    } else if (shouldRefocusLastWidget) {
      focusAfterInput(last, isKey, { preventScroll: true });
    } else if (shouldFocusTarget) {
      // Back to the cell, in navigation mode.
      if (this.openCell) {
        this.closeCell();
      }
      focusAfterInput(target, isKey, { preventScroll: true });
    } else if (hasFocusLeftTarget) {
      // Never take it back.
      this.hasFocus = false;
    }
  }

  /**
   * Scrolls `target`, in logical row `row`, into view (#270, D9). `'top'` and `'bottom'` first
   * show the start or the end of the data: a stuck cell is always in view, its data are not. A
   * grid that grows with its rows does not scroll, so those writes do nothing there. A cell in a
   * stuck row is already in view on the block axis, so only the sideways scroll may change.
   */
  private revealCell(target: HTMLElement, reveal: Reveal, row: number): void {
    const host = this.port.host;
    if (reveal === 'top') {
      host.scrollTo({ top: 0, behavior: 'instant' });
    } else if (reveal === 'bottom') {
      host.scrollTo({ top: host.scrollHeight, behavior: 'instant' });
    }
    const top = host.scrollTop;
    // Without the stuck rows' scroll margin, kept for focus the browser moves: the page around
    // the grid then shows the cell's real box.
    host.classList.add('revealing');
    scrollToNearest(host, target);
    host.classList.remove('revealing');
    if (this.port.inStuckRow(row)) {
      host.scrollTo({ top, behavior: 'instant' });
    }
  }

  /**
   * After a focus-out, once the gestures had their say: focus that left the open cell closes it
   * (a click elsewhere, or the content's own logic), and focus that left the grid clears "holds
   * focus". A removed element changes neither: `sync()` recovers it.
   */
  private onFocusLeft(focused: Element | null, targetConnected: boolean): void {
    const focusLeftOpenCell = this.openCell !== null && !this.openCell.contains(focused);
    const isStillOpen = this.port.staysOpen() && this.port.ownFocusTarget(focused) === null;
    if (focusLeftOpenCell && targetConnected && !isStillOpen) {
      this.closeCell();
    }
    const isInGrid =
      this.port.ownFocusTarget(focused) !== null ||
      (focused !== null && focused === this.port.stateCell());
    if (isInGrid || !targetConnected) {
      return;
    }
    this.hasFocus = false;
    this.stateHadFocus = false;
  }
}

/** What the active cell is recovered from. */
interface FocusSource {
  readonly keys: RowKeys;
  readonly ids: readonly string[];
  readonly plan: HeaderPlan;
  readonly layout: WjGridLayout;
  readonly home: HomeColumn | undefined;
  readonly filterRow: boolean;
  /** The keys of the rows whose detail is open (#287). */
  readonly openDetails: ReadonlySet<unknown>;
}

/** The keys that scroll a detail taller than the view, with their direction. */
const SCROLL_KEYS: ReadonlyMap<string, 1 | -1> = new Map([
  ['ArrowDown', 1],
  ['PageDown', 1],
  ['ArrowUp', -1],
  ['PageUp', -1],
]);

/**
 * A detail follows its master, and gives it the focus when it closes (#287, D5). It has no column of
 * its own, so it stays entered when that of its master's cell goes.
 */
function recoverDetail(
  active: DetailFocus,
  recoverCell: (cell: CellFocus) => CellFocus | null,
  openDetails: ReadonlySet<unknown>,
): ActiveCell | null {
  const master = masterCellOf(active);
  const next = recoverCell(master);
  const isOpen = next?.rowKey === active.rowKey && openDetails.has(active.rowKey);
  if (next === null || next.place.section !== 'data' || !isOpen) {
    return next && { ...next, mode: 'navigation' };
  }
  return next === master ? active : { ...detailUnder(next), mode: active.mode };
}

/** A group cell carries `data-wj-grid-group` and no `data-wj-grid-cell` (D11). */
function isGroupCell(element: HTMLElement): boolean {
  return element.dataset['wjGridGroup'] !== undefined;
}

function isSameGroup(group: GroupFocus, active: ActiveCell | null): boolean {
  return (
    active?.kind === 'group' &&
    active.groupId === group.groupId &&
    active.originColumnId === group.originColumnId
  );
}

/** The column of a filter cell, which carries `data-wj-grid-filter` and no `data-wj-grid-cell`. */
function filterColumnOf(element: HTMLElement): string | undefined {
  return element.dataset['wjGridFilter'];
}

/** The leaf header of a column, under a group cell or over a filter cell, for recovery to finish. */
function leafHeaderOf(columnId: string, ids: readonly string[]): CellFocus {
  return {
    kind: 'cell',
    row: 0,
    column: Math.max(0, ids.indexOf(columnId)),
    rowKey: null,
    columnId,
    place: { section: 'header' },
    mode: 'navigation',
  };
}

/** Ctrl+Home shows the top of the data, Ctrl+End their end when there are rows; other keys the cell. */
function revealFor(event: KeyboardEvent, rows: boolean): Reveal {
  if (isCtrlOrMeta(event) && event.key === 'Home') {
    return 'top';
  }
  return isCtrlOrMeta(event) && event.key === 'End' && rows ? 'bottom' : 'nearest';
}

/** The logical row of the active cell or detail; a group or filter cell, in the header block, counts as 0. */
function activeRow(active: ActiveCell | null): number {
  return rowOfFocus(active)?.row ?? 0;
}
