import { computed, signal } from '@angular/core';
import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { RowMoveCommands } from '../../core/contracts/row-drag-port';
import type { RowMovingPort } from '../../core/contracts/row-moving-port';
import type { CellPlace } from '../../core/logic/cell-range';
import { clamp } from '../../core/logic/clamp';
import { isInWidget, isOnRowHandle } from '../../core/logic/grid-widgets';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { type RowPlace, type RowPlaces, isAtHome, rowPlaces } from '../../core/logic/row-places';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import { type HeldRows, MovableRows } from './movable-rows';

const MOVE_ROW = 'move-row';

/** What moves, and where it would go. */
interface RowMove extends HeldRows {
  /** What the rows are called: the name of the one, or how many they are. */
  readonly name: string;
}

/** A line at a height, or with a `height` of its own around a row, in rem. */
interface RowLine {
  readonly top: number;
  readonly height: number | null;
}

/** A move the app was asked for, until its rows show it. */
interface AskedMove {
  readonly move: RowMove;
  readonly place: RowPlace;
}

/**
 * Moving rows (#289, D3 to D8): what moves and where to, the places, and the move mode, for keys
 * and two taps; `RowDrag` moves them with the pointer. It changes no row: it asks the app.
 */
export class RowMoving<T>
  extends GestureOwnerBase
  implements KeyHandler, CellMenuCommands, RowMoveCommands
{
  /** Whether rows can move now. */
  readonly isOn = computed(() => this.port.isOffered() && !this.port.isSorted());

  private readonly move = signal<RowMove | null>(null);

  /** A drag holds the rows, and is the gesture that runs: not the move mode. */
  private readonly isDragged = signal(false);

  /** The place chosen; `null` for where the held row is. Apart, so a step keeps the list of places. */
  private readonly place = signal<RowPlace | null>(null);

  /** Another object each time the user chose a place, for the grid to scroll to the line. */
  readonly choice = signal<object | null>(null);

  /** The places of the move, for the rows there are now; `null` without any. */
  private readonly options = computed<RowPlaces | null>(() => {
    const move = this.move();
    return move && rowPlaces(this.rows.toPlace(move));
  });

  /** The index of the place among them; -1 without one. */
  private readonly index = computed(() => {
    const options = this.options();
    return options === null ? -1 : indexOfPlace(options, this.place());
  });

  /** Where the line is drawn, in rem from the first row; `null` without a move. */
  readonly line = computed(() => {
    const place = this.chosen();
    return place && this.lineAt(place);
  });

  /** What moves is gone, or cannot move any more. */
  readonly isStale = computed(() => {
    const move = this.move();
    if (move === null) {
      return false;
    }
    return !this.isOn() || this.options() === null || !this.canAllMove(move.moved);
  });

  private asked: AskedMove | null = null;

  /** The last click placed rows. */
  private isPlacedByClick = false;

  private readonly rows: MovableRows<T>;

  constructor(private readonly port: RowMovingPort<T>) {
    super();
    this.rows = new MovableRows(port);
  }

  isActive(): boolean {
    return this.isHeld() && !this.isDragged();
  }

  columnId(): string | null {
    return null;
  }

  override suppressesTooltip(): boolean {
    return this.isActive();
  }

  /** Whether the user may move a row, now or without a sort. */
  canMove(row: T): boolean {
    const moveRows = this.port.moveRows();
    const isAllowed = typeof moveRows === 'function' ? moveRows(row) : moveRows;
    return isAllowed && this.port.isOffered() && !this.port.isFullWidth(row);
  }

  /** Whether a row is one of those that move. */
  isMoving(key: unknown): boolean {
    return this.move()?.moved.has(key) ?? false;
  }

  /** In move mode every key; else Enter on the cell of a handle. */
  onKey(event: KeyboardEvent): KeyOutcome {
    if (this.isActive()) {
      this.onModeKey(event);
      return 'stop';
    }
    const row = event.key === 'Enter' && !hasAnyModifier(event) ? this.activeHandleRow() : null;
    if (row === null) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.start(row);
    }
    return 'stop';
  }

  /** A press on a handle leaves the focus on its cell, where the keys work. */
  onMouseDown(event: MouseEvent, cell: HTMLElement | null): void {
    if (cell && isOnRowHandle(event.target)) {
      event.preventDefault();
      cell.focus({ preventScroll: true });
    }
  }

  /** A click on a handle; `true` when it was one, so it does nothing else. */
  onClick(event: MouseEvent, cell: HTMLElement | null): boolean {
    if (event.detail < 2) {
      this.isPlacedByClick = false;
    }
    if (!cell || !isOnRowHandle(event.target)) {
      return false;
    }
    const row = this.dataRowOf(cell);
    if (row !== null) {
      this.start(row);
    }
    return true;
  }

  /**
   * A click in move mode: on a row it places the rows and moves them; elsewhere it gives up. A
   * click whose press started on another cell (a pan) leaves the mode on. `false` on a widget,
   * which does what it does.
   */
  onModeClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): boolean {
    const target = event.target as Element;
    const isPan = pressed !== null && pressed !== cell;
    if (isPan || target.closest('wj-grid-menu') !== null) {
      return true;
    }
    const row = cell && this.dataRowOf(cell);
    const isOnWidget = cell !== null && isInWidget(target, cell) && !isOnRowHandle(target);
    if (cell === null || row === null || isOnWidget) {
      this.cancel();
      return !isOnWidget;
    }
    this.placeAt(row, event.clientY, cell);
    this.commit();
    this.isPlacedByClick = true;
    return true;
  }

  /** Whether a double click began with the one that placed rows, and is no other command. */
  endsWithDoubleClick(): boolean {
    return this.isPlacedByClick;
  }

  /** Focus that leaves the grid gives up: nothing is shown moved. */
  override onFocusLeft(focused: Element | null, targetConnected: boolean): void {
    if (this.isActive() && targetConnected && !this.port.host.contains(focused)) {
      this.cancel();
    }
  }

  /** Something else takes over: also when it asks to commit, as nothing is shown moved (D6). */
  end(): void {
    if (this.isActive()) {
      this.drop();
    }
  }

  drop(): void {
    this.port.announcer.cancel();
    this.move.set(null);
  }

  /** Ends a move whose rows went, or that a sort came over. */
  dropStale(): void {
    if (this.isStale()) {
      this.cancel();
    }
  }

  menuItems({ cell }: CellMenuSubject): readonly MenuItem[] {
    const row = this.port.rowAt(cell.row);
    if (row === null || !this.canMove(row)) {
      return [];
    }
    const texts = this.port.intl.texts();
    return [
      {
        id: MOVE_ROW,
        label: texts.menuMoveRow,
        kind: 'command',
        group: 'cells',
        startsGroup: true,
        disabled: !this.isOn(),
        hint: this.isOn() ? undefined : texts.rowMoveOrdered,
      },
    ];
  }

  runMenuItem(_id: string, cell: CellPlace): void {
    this.start(cell.row);
  }

  /** The user went on: what the app does later with a move is no answer to it. */
  forgetAsked(): void {
    this.asked = null;
  }

  /** The rows changed: when they show the move that was asked, says so and shows the row. */
  noteRows(): void {
    const { asked } = this;
    if (asked === null || !this.isShown(asked)) {
      return;
    }
    this.asked = null;
    this.port.announcer.announce(this.port.intl.texts().rowsMoved(asked.move.name));
    if (this.port.focus.holds()) {
      this.activate(asked.move.held, 'nearest');
    }
  }

  canDrag(index: number): boolean {
    const row = this.port.rowAt(index);
    const canMove = row !== null && this.canMove(row) && this.isOn();
    return canMove && this.staysAny(index);
  }

  takeUp(index: number): void {
    const row = this.port.rowAt(index);
    const move = row === null ? null : this.moveOf(index, row);
    // Without a place to go to, as when no group takes it, the row stays down.
    if (move && rowPlaces(this.rows.toPlace(move)) !== null) {
      this.isDragged.set(true);
      this.hold(index, move);
    }
  }

  isHeld(): boolean {
    return this.move() !== null;
  }

  /** On a row without a place of its own, such as one of a group they may not go to, back home. */
  placeOnSide(row: number, side: 'upper' | 'lower'): void {
    const options = this.options();
    if (options) {
      this.place.set(options.places[options[side][row]] ?? null);
    }
  }

  letGo(how: 'commit' | 'cancel'): void {
    if (how === 'commit') {
      this.commit();
    } else {
      this.cancel();
    }
  }

  /** Starts move mode with the row at a place of the page. */
  private start(index: number): void {
    const row = this.port.rowAt(index);
    if (row === null || !this.canMove(row) || this.port.gestures.busy()) {
      return;
    }
    if (!this.isOn()) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveOrdered);
      return;
    }
    const move = this.moveOf(index, row);
    if (rowPlaces(this.rows.toPlace(move)) === null) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
      return;
    }
    this.port.cellTooltip.hideTooltip();
    this.isDragged.set(false);
    this.hold(index, move);
    this.choice.set({});
    this.port.announcer.announceLater(() => {
      return this.port.intl.texts().rowMoveStarted(move.name, ...this.position());
    });
  }

  /** Whether a row stays when the one at `index` moves: without the list of places. */
  private staysAny(index: number): boolean {
    const held = this.port.keys()[index];
    if (!this.port.isSelected(held)) {
      return this.port.keys().length > 1;
    }
    return [...this.rows.byKey()].some(([key, row]) => !this.goesAlong(key, row));
  }

  private hold(index: number, move: RowMove): void {
    this.takeFocus(index);
    this.move.set(move);
    this.place.set(null);
  }

  /** The row of the handle, with the selected ones when it is one of them (D3). */
  private moveOf(index: number, row: T): RowMove {
    const held = this.port.keys()[index];
    const others = this.port.isSelected(held) ? this.selectedKeys() : [];
    const moved = new Set([held, ...others]);
    const name =
      moved.size === 1 ? this.port.nameOf(row) : this.port.intl.texts().rowsToMove(moved.size);
    return { held, moved, name };
  }

  /** The selected rows of the page that may move, those of closed groups with them. */
  private selectedKeys(): readonly unknown[] {
    return [...this.rows.byKey()]
      .filter(([key, row]) => this.goesAlong(key, row))
      .map(([key]) => key);
  }

  private goesAlong(key: unknown, row: T): boolean {
    return this.port.isSelected(key) && this.canMove(row);
  }

  /** The keys go to the cell of the handle, wherever the focus was: a menu, or a finger. */
  private takeFocus(index: number): void {
    const row = rowOf('data', index, this.port.counts());
    const column = this.focusColumn();
    this.port.focus.activate({ row, column });
    this.port.cellAt(row, column)?.focus({ preventScroll: true });
  }

  /** The column of the handles, else that of the focus. */
  private focusColumn(): number {
    const active = this.port.focus.active();
    const own = active?.kind === 'cell' ? active.column : 0;
    const handles = this.port.layout() === 'cards' ? -1 : this.port.handleColumn();
    return handles < 0 ? own : handles;
  }

  private activate(key: unknown, reveal: 'nearest' | null): void {
    const index = this.port.keys().indexOf(key);
    if (index < 0) {
      // In a closed group now: its row has the focus.
      return;
    }
    const row = rowOf('data', index, this.port.counts());
    this.port.focus.activate({ row, column: this.focusColumn() }, { reveal });
  }

  private onModeKey(event: KeyboardEvent): void {
    // Tab goes on: the focus that leaves gives up. So do the shortcuts of the browser.
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (event.key !== 'Tab' && !isShortcut) {
      event.preventDefault();
    }
    if (hasAnyModifier(event)) {
      return;
    }
    const last = (this.options()?.places.length ?? 0) - 1;
    switch (event.key) {
      case 'ArrowUp':
        return this.stepTo(this.index() - 1);
      case 'ArrowDown':
        return this.stepTo(this.index() + 1);
      case 'PageUp':
        return this.stepTo(this.pageAway(-1));
      case 'PageDown':
        return this.stepTo(this.pageAway(1));
      case 'Home':
        return this.stepTo(0);
      case 'End':
        return this.stepTo(last);
      case 'Enter':
        return event.repeat ? undefined : this.commit();
      case 'Escape':
        return this.cancel();
    }
  }

  /** Goes to a place, or the nearest there is, and says its position. */
  private stepTo(index: number): void {
    this.goTo(index);
    this.port.announcer.announceLater(() => {
      return this.port.intl.texts().rowPosition(...this.position());
    });
  }

  private goTo(index: number): void {
    const places = this.options()?.places ?? [];
    const place = places[Math.min(Math.max(index, 0), places.length - 1)];
    if (place) {
      this.place.set(place);
      this.choice.set({});
    }
  }

  /** The place about a page away. */
  private pageAway(direction: 1 | -1): number {
    const options = this.options()!;
    const index = this.index();
    const counts = this.port.counts();
    const drawnAt = this.port.keys().indexOf(options.places[index].key);
    const first = rowOf('data', 0, counts);
    const row = clamp(this.port.pageTarget(first + drawnAt, direction) - first, 0, counts.data - 1);
    const away = options[direction === 1 ? 'lower' : 'upper'][row];
    // Never less than a step: a row may be taller than the view, or have no place.
    return direction === 1
      ? Math.max(away, index + 1)
      : Math.min(away < 0 ? index : away, index - 1);
  }

  /** Takes the place on the side of a row that a point of the viewport is on. */
  private placeAt(row: number, y: number, cell: HTMLElement): void {
    const box = (cell.closest('[role=row]') ?? cell).getBoundingClientRect();
    this.placeOnSide(row, y < box.top + box.height / 2 ? 'upper' : 'lower');
  }

  /** Ends the move, and asks the app for the move unless the rows are there already. */
  private commit(): void {
    const move = this.move();
    const place = this.chosen();
    if (!move || !place) {
      return;
    }
    const anchor = this.rows.byKey().get(place.anchorKey) ?? null;
    const changes = anchor === null ? null : this.rows.changesTo(anchor, move.moved);
    const isHome = isAtHome(this.rows.toPlace(move), this.options()!, this.index());
    this.move.set(null);
    this.activate(move.held, null);
    if (isHome || changes === null) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
      return;
    }
    this.port.announcer.cancel();
    this.asked = { move, place };
    const rows = this.rows.withKeys(move.moved);
    this.port.emit({ rows, anchor, side: place.side, changes });
  }

  private cancel(): void {
    const move = this.move();
    if (move) {
      this.move.set(null);
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
    }
  }

  /** Whether rows are all on the page, and may move. */
  private canAllMove(moved: ReadonlySet<unknown>): boolean {
    const rows = this.rows.withKeys(moved);
    return rows.length === moved.size && rows.every((row) => this.canMove(row));
  }

  private lineAt({ kind, key }: RowPlace): RowLine {
    const row = this.port.keys().indexOf(key);
    const start = this.port.offsetOf(row);
    const extent = this.port.extentOf(row);
    return {
      top: kind === 'after' ? start + extent : start,
      height: kind === 'inside' ? extent : null,
    };
  }

  /** Whether the moved rows are next to their anchor, on its side, also in a closed group. */
  private isShown({ move, place }: AskedMove): boolean {
    const keys = [...this.rows.byKey().keys()];
    const anchor = keys.indexOf(place.anchorKey);
    const size = move.moved.size;
    const first = place.side === 'after' ? anchor + 1 : anchor - size;
    const beside = first < 0 ? [] : keys.slice(first, first + size);
    const isBeside = beside.length === size && beside.every((key) => move.moved.has(key));
    return anchor >= 0 && isBeside && this.areInGroupOf(place.anchorKey, beside);
  }

  /** The app may have moved the rows and not written the values that put them in the group. */
  private areInGroupOf(anchorKey: unknown, keys: readonly unknown[]): boolean {
    const { groupOfRow } = this.port.groups;
    const group = groupOfRow(anchorKey);
    return keys.every((key) => groupOfRow(key) === group);
  }

  /** The place chosen, or where the held row is. */
  private chosen(): RowPlace | null {
    return this.options()?.places[this.index()] ?? null;
  }

  /**
   * The position the rows would have, from 1, how many there are, and the group: on all pages, or in
   * the group.
   */
  private position(): readonly [number, number | null, string | null] {
    const move = this.move();
    const place = this.chosen();
    const inGroup = move && place && this.rows.positionIn(place, move);
    if (inGroup) {
      return [inGroup.position, inGroup.total, inGroup.label];
    }
    const total = this.port.rowTotal();
    const position = this.port.rowsBefore() + this.index() + 1;
    return [position, total === null ? null : total - (move?.moved.size ?? 0) + 1, null];
  }

  /** The place on the page of the row whose handle has the focus; `null` elsewhere, and in cards. */
  private activeHandleRow(): number | null {
    const active = this.port.focus.active();
    const isOnHandle =
      active?.kind === 'cell' &&
      active.place.section === 'data' &&
      this.port.layout() === 'table' &&
      active.column === this.port.handleColumn();
    const row = isOnHandle ? this.port.rowAt(active.place.index) : null;
    return isOnHandle && row !== null && this.canMove(row) ? active.place.index : null;
  }

  /** The place on the page of the row a cell is in; `null` for the header and pinned rows. */
  dataRowOf(cell: HTMLElement): number | null {
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    return place.section === 'data' ? place.index : null;
  }
}

/** Where a place is now; where the held row is, when it is gone or not chosen yet. */
function indexOfPlace({ places, start }: RowPlaces, place: RowPlace | null): number {
  const index = places.findIndex(({ kind, key }) => kind === place?.kind && key === place?.key);
  return place === null || index < 0 ? start : index;
}
