import { type Signal, computed, signal } from '@angular/core';
import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { PointerOnRow, RowMoveCommands } from '../../core/contracts/row-drag-port';
import type { RowMovingPort } from '../../core/contracts/row-moving-port';
import type { CellPlace } from '../../core/logic/cell-range';
import type { ExchangeGrid } from '../../core/services/row-exchanges';
import { clamp } from '../../core/logic/clamp';
import { isInWidget, isOnRowHandle } from '../../core/logic/grid-widgets';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { type RowPlace, type RowPlaces, placeBeside } from '../../core/logic/row-places';
import { type RowRoom, roomFor } from '../../core/logic/row-room';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import { MovableRows } from './movable-rows';
import { MovableTree } from './movable-tree';
import { type HeldRows, type MoveScope, rowsWith } from './move-scope';
import { type RowLine, lineAt } from './row-line';

const MOVE_ROW = 'move-row';

/** Before the id of the other grid. */
const MOVE_ROW_TO = 'move-row-to:';

/** How far to the side a drag goes to another level of a tree, in rem. */
const LEVEL_STEP = 1.5;

/** What moves, and where it would go. */
interface RowMove extends HeldRows {
  /** What the rows are called: the name of the one, or how many they are. */
  readonly name: string;
}

/** A move the app was asked for, until its rows show it. */
interface AskedMove {
  readonly move: RowMove;
  readonly place: RowPlace;
}

/** Rows another grid asked its app for, until they are gone from this one. */
interface GivenRows {
  readonly move: RowMove;
  /** The name of that grid. */
  readonly label: string;
  /** The row that takes the focus. */
  readonly heir: unknown;
}

/**
 * Moving rows (#289, D3 to D8): what moves and where to, the places, and the move mode, for keys
 * and two taps; `RowDrag` moves them with the pointer. It changes no row: it asks the app.
 */
export class RowMoving<T>
  extends GestureOwnerBase
  implements KeyHandler, CellMenuCommands, RowMoveCommands
{
  /** Whether rows can move within the grid now. */
  readonly isOn = computed(
    () => this.port.isOffered() && this.port.moveRows() !== false && !this.port.isSorted(),
  );

  /** Whether a handle does something now: rows move here, or go to another grid. */
  readonly isUsable = computed(() => this.isOn() || this.canGive());

  readonly canGive = computed(() => this.port.exchange.others().length > 0);

  private readonly move = signal<RowMove | null>(null);

  /** A drag holds the rows, and is the gesture that runs: not the move mode. */
  private readonly isDragged = signal(false);

  /** The pointer of a drag is on no grid: letting go there moves nothing. */
  private readonly isOutside = signal(false);

  /** The place chosen; `null` for where the held row is. Apart, so a step keeps the list of places. */
  private readonly place = signal<RowPlace | null>(null);

  /** Another object each time the user chose a place, for the grid to scroll to the line. */
  readonly choice = signal<object | null>(null);

  /** The places of the move, for the rows there are now; `null` without any. */
  private readonly options = computed<RowPlaces | null>(() => {
    const move = this.move();
    return move && this.placesFor(move);
  });

  /** Tells whether a row goes along; `null` without a move. */
  private readonly goes = computed(() => {
    const move = this.move();
    return move && this.rows().whichGo(move.moved);
  });

  /** The index of the place among them; -1 without one. */
  private readonly index = computed(() => {
    const options = this.options();
    return options === null ? -1 : indexOfPlace(options, this.place());
  });

  /** The pointer of a drag is not on this grid. */
  private readonly isElsewhere = computed(() => this.isOutside() || this.port.exchange.isAway());

  /** The room the others make for a dragged row; `null` without one over this grid (#947, D5). */
  private readonly room = computed<RowRoom | null>(() => {
    const move = this.isDragged() && !this.isElsewhere() ? this.move() : null;
    const keys = this.port.keys();
    const held = move ? keys.indexOf(move.held) : -1;
    if (held < 0) {
      return null;
    }
    const place = this.index() === this.options()?.start ? null : this.chosen();
    return roomFor({
      held,
      place: place && { kind: place.kind, row: keys.indexOf(place.key) },
      offsetOf: (index) => this.port.offsetOf(index),
      extentOf: (index) => this.port.extentOf(index),
      goesAlong: (index) => this.isMoving(keys[index]),
    });
  });

  /** Where the line is drawn, in rem from the first row; `null` without one in this grid. */
  readonly line = computed<RowLine | null>(() => {
    const place = this.isElsewhere() ? null : this.chosen();
    const slot = this.room()?.slot;
    return slot
      ? { kind: 'slot', ...slot, level: place?.level ?? 0 }
      : place && lineAt(place, this.port);
  });

  /** What a drag holds, when the held row under the pointer does not say it (#947, D9). */
  readonly dragLabel = computed<string | null>(() => {
    const move = this.isDragged() ? this.move() : null;
    const isOneSeen = move?.moved.size === 1 && move.moved.has(move.held) && !this.isElsewhere();
    return isOneSeen ? null : (move?.name ?? null);
  });

  /** What moves is gone, or cannot move any more. */
  readonly isStale = computed(() => {
    const move = this.move();
    if (move === null) {
      return false;
    }
    const isNowhere = this.options() === null && !(this.isDragged() && this.canGive());
    return isNowhere || !this.canAllMove(move.moved);
  });

  /** What goes to another grid. */
  private readonly leaving = computed<readonly T[]>(() => {
    const move = this.move();
    return move ? this.rows().leaving(move.moved) : [];
  });

  private asked: AskedMove | null = null;
  private given: GivenRows | null = null;

  /** The last click placed rows. */
  private isPlacedByClick = false;

  private readonly rows: Signal<MoveScope<T>>;

  constructor(private readonly port: RowMovingPort<T>) {
    super();
    const rows = new MovableRows(port);
    const tree = new MovableTree(port);
    this.rows = computed(() => (port.tree.isOn() ? tree : rows));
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

  /** Whether the user may move a row, now or without a sort, or give it to another grid. */
  canMove(row: T): boolean {
    const moveRows = this.port.moveRows();
    // Without `moveRows` there are handles for another grid only.
    const isAllowed = typeof moveRows !== 'function' || moveRows(row);
    return isAllowed && this.port.isOffered() && !this.port.isFullWidth(row);
  }

  /** Whether a row is one of those that move, or under one. */
  isMoving(key: unknown): boolean {
    return this.goes()?.(key) ?? false;
  }

  /** How a row makes room for a dragged one, as a CSS `translate`; `null` at its place. */
  shiftOf(index: number): string | null {
    const room = this.room();
    return room && index >= room.first && index < room.end ? `0 ${room.shift}rem` : null;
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
    this.endMove();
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
    return [...this.moveItems(cell.row), ...this.giveItems()];
  }

  runMenuItem(id: string, cell: CellPlace): void {
    if (id === MOVE_ROW) {
      this.start(cell.row);
    } else {
      this.giveLast(id.slice(MOVE_ROW_TO.length), cell.row);
    }
  }

  /** The user went on: what the app does later with a move is no answer to it. */
  forgetAsked(): void {
    this.asked = null;
    this.given = null;
  }

  /** The rows changed: when they show the move that was asked, says so and shows the row. */
  noteRows(): void {
    this.noteGiven();
    const { asked } = this;
    if (asked === null || !this.rows().areAt(asked.place, asked.move.moved)) {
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
    const canMove = row !== null && this.canMove(row);
    return canMove && (this.canGive() || (this.isOn() && this.staysAny(index)));
  }

  takeUp(index: number): void {
    // The drag takes the place of move mode, also when this row stays down.
    this.end();
    const row = this.port.rowAt(index);
    const move = row === null ? null : this.moveOf(index, row);
    // Without a place to go to, as when no group takes it, the row stays down.
    if (move && (this.canGive() || this.placesFor(move) !== null)) {
      this.isDragged.set(true);
      this.hold(index, move);
    }
  }

  isHeld(): boolean {
    return this.move() !== null;
  }

  /** On a row without a place of its own, such as one of a group they may not go to, back home. */
  placeOn({ row, part, aside }: PointerOnRow): void {
    this.isOutside.set(false);
    this.port.exchange.withdraw();
    const options = this.options();
    if (options) {
      const level = options.places[options.start].level + Math.round(aside / LEVEL_STEP);
      this.place.set(options.places[placeBeside(options, row, { part, level })] ?? null);
    }
  }

  gridAt(x: number, y: number): ExchangeGrid | null {
    return this.port.exchange.gridAt(x, y);
  }

  leaveGrids(): void {
    this.port.exchange.withdraw();
    this.isOutside.set(true);
  }

  offerTo(grid: ExchangeGrid, y: number): void {
    this.isOutside.set(false);
    this.port.exchange.offerTo(grid, this.leaving(), y);
  }

  letGo(how: 'commit' | 'cancel'): void {
    if (how === 'cancel' || this.isOutside()) {
      this.cancel();
    } else if (this.port.exchange.isAway()) {
      this.give();
    } else {
      this.commit();
    }
  }

  /** Starts move mode with the row at a place of the page. */
  private start(index: number): void {
    const row = this.port.rowAt(index);
    if (row === null || !this.canMove(row) || this.port.gestures.busy()) {
      return;
    }
    if (!this.isOn()) {
      this.startElsewhere(index);
      return;
    }
    const move = this.moveOf(index, row);
    if (this.placesFor(move) === null && this.canGive()) {
      this.startElsewhere(index);
      return;
    }
    if (this.placesFor(move) === null) {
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

  /** The row has no other place here: the menu has the grids it can go to. */
  private startElsewhere(index: number): void {
    const row = rowOf('data', index, this.port.counts());
    const cell = this.canGive() ? this.port.cellAt(row, this.focusColumn()) : null;
    if (cell) {
      this.port.openMenu(cell);
    } else if (this.port.isSorted()) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveOrdered);
    }
  }

  /** Where rows can go in this grid; `null` when they cannot. */
  private placesFor(move: RowMove): RowPlaces | null {
    return this.isOn() ? this.rows().placesFor(move) : null;
  }

  private moveItems(index: number): readonly MenuItem[] {
    const canOnlyGive = this.canGive() && this.isOn() && !this.staysAny(index);
    if (this.port.moveRows() === false || canOnlyGive) {
      return [];
    }
    const texts = this.port.intl.texts();
    return [
      {
        id: MOVE_ROW,
        label: texts.menuMoveRow,
        kind: 'command',
        group: 'cells',
        icon: 'move',
        startsGroup: true,
        disabled: !this.isOn(),
        hint: this.isOn() ? undefined : texts.rowMoveOrdered,
      },
    ];
  }

  private giveItems(): readonly MenuItem[] {
    const texts = this.port.intl.texts();
    return this.port.exchange.others().map((grid, index) => {
      const { id, label } = grid.exchange()!;
      return {
        id: `${MOVE_ROW_TO}${id}`,
        label: texts.menuMoveRowTo(label),
        kind: 'command',
        group: 'cells',
        icon: 'move-to',
        startsGroup: index === 0,
      };
    });
  }

  /** The grid the rows are over asks its app for them. */
  private give(): void {
    const move = this.move()!;
    const label = this.port.exchange.give();
    this.endMove();
    this.waitForGone(move, label);
  }

  private giveLast(id: string, index: number): void {
    const row = this.port.rowAt(index);
    if (row !== null) {
      const move = this.moveOf(index, row);
      this.waitForGone(move, this.port.exchange.giveLast(id, this.rows().leaving(move.moved)));
    }
  }

  private waitForGone(move: RowMove, label: string | null): void {
    if (label === null) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
      return;
    }
    this.asked = null;
    this.given = { move, label, heir: this.heirOf(move) };
  }

  /** The first row that stays after the held one, else the last before it. */
  private heirOf({ held, moved }: RowMove): unknown {
    const goes = this.rows().whichGo(moved);
    const keys = this.port.keys();
    const at = keys.indexOf(held);
    const stays = (key: unknown, index: number): boolean =>
      !goes(key) && this.port.rowAt(index) !== null;
    const after = keys.findIndex((key, index) => index > at && stays(key, index));
    const before = keys.reduce<number>(
      (last, key, index) => (index < at && stays(key, index) ? index : last),
      -1,
    );
    return keys[after < 0 ? before : after];
  }

  /** The app took out rows given away, maybe not all: says so, and the row after has the focus. */
  private noteGiven(): void {
    const { given } = this;
    if (given === null) {
      return;
    }
    const { move, label, heir } = given;
    const left = new Set(this.port.rows().map((row) => this.port.rowKey(row)));
    const gone = [...move.moved].filter((key) => !left.has(key));
    if (gone.length === 0) {
      return;
    }
    this.given = null;
    const texts = this.port.intl.texts();
    const name = gone.length === move.moved.size ? move.name : texts.rowsToMove(gone.length);
    this.port.announcer.announce(texts.rowsMovedTo(name, label));
    if (this.port.focus.holds() && !left.has(move.held)) {
      this.activate(heir, 'nearest');
    }
  }

  private endMove(): void {
    this.port.exchange.withdraw();
    this.isOutside.set(false);
    this.move.set(null);
  }

  /** Whether a row stays when the one at `index` moves: without the list of places. */
  private staysAny(index: number): boolean {
    const held = this.port.keys()[index];
    if (!this.port.isSelected(held)) {
      return this.port.keys().length > 1;
    }
    const rows = this.rows();
    const goes = rows.whichGo(rows.movedOf(this.selectedKeys()));
    return [...rows.byKey().keys()].some((key) => !goes(key));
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
    const moved = this.rows().movedOf([...new Set([held, ...others])]);
    // In a tree the one row may be another, that of the handle being under it.
    const [only = row] = rowsWith(this.rows().byKey(), moved);
    const name =
      moved.size === 1 ? this.port.nameOf(only) : this.port.intl.texts().rowsToMove(moved.size);
    return { held, moved, name };
  }

  /** The selected rows of the page that may move, those that closed ones hide with them. */
  private selectedKeys(): readonly unknown[] {
    return [...this.rows().byKey()]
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
      // In a closed group or row now, which has the focus.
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
    const options = this.options();
    const box = (cell.closest('[role=row]') ?? cell).getBoundingClientRect();
    if (options) {
      const point = { part: (y - box.top) / box.height, level: null };
      this.place.set(options.places[placeBeside(options, row, point)] ?? null);
    }
  }

  /** Ends the move, and asks the app for the move unless the rows are there already. */
  private commit(): void {
    const move = this.move();
    const place = this.chosen();
    if (!move || !place) {
      this.cancel();
      return;
    }
    const isHome = this.options()!.home === this.index();
    this.endMove();
    this.activate(move.held, null);
    if (isHome) {
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
      return;
    }
    this.port.announcer.cancel();
    this.given = null;
    this.asked = { move, place };
    const rows = rowsWith(this.rows().byKey(), move.moved);
    this.port.emit({ rows, ...this.rows().requestFor(place, move.moved) });
  }

  private cancel(): void {
    const move = this.move();
    if (move) {
      this.endMove();
      this.port.announcer.announce(this.port.intl.texts().rowMoveCancelled(move.name));
    }
  }

  /** Whether rows are all on the page, and may move. */
  private canAllMove(moved: ReadonlySet<unknown>): boolean {
    const rows = rowsWith(this.rows().byKey(), moved);
    return rows.length === moved.size && rows.every((row) => this.canMove(row));
  }

  /** The place chosen, or where the held row is. */
  private chosen(): RowPlace | null {
    return this.options()?.places[this.index()] ?? null;
  }

  /**
   * The position the rows would have, from 1, how many there are, and the group or the row: on all pages, or in
   * the group, or under the row.
   */
  private position(): readonly [number, number | null, string | null] {
    const move = this.move();
    const place = this.chosen();
    const within = move && place && this.rows().positionOf(place, move);
    if (within) {
      return [within.position, within.total, within.label];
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
  const index = places.findIndex(
    ({ kind, key, level }) => kind === place?.kind && key === place.key && level === place.level,
  );
  return place === null || index < 0 ? start : index;
}
