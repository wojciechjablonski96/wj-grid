import { isInSpan } from '../../core/logic/column-spans';
import { computed, signal } from '@angular/core';
import type { CellMenuCommands } from '../../core/contracts/cell-menu-commands';
import type { CellMenuPort } from '../../core/contracts/cell-menu-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { MenuStatus } from '../../core/contracts/menu-status';
import { type CellPlace, edgesAt, rectBetween } from '../../core/logic/cell-range';
import { isInFullWidthRow } from '../../core/logic/grid-widgets';
import { type Box, boxInside } from '../../core/logic/placement';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridMenuItem } from '../../core/model/wj-grid-menu';
import { appMenuItems } from './app-menu-items';
import { isContextMenuKey } from './menu-key';
import type { MenuAnchor, MenuChoice } from './wj-grid-menu';

/** The place of the app's items among the lists of the menu. */
const APP = 0;

/** The open menu; everything in it is as it was when it opened. */
interface OpenCellMenu {
  /** Another one each time, for the menu to be placed anew. */
  readonly id: string;
  readonly rowKey: unknown;
  /** `null` for a menu about the row only. */
  readonly columnId: string | null;
  readonly isOnRange: boolean;
  /** Of a row of the app, not of a group. */
  readonly isOnRow: boolean;
  readonly appItems: readonly WjGridMenuItem[];
  /** One list per part of the menu: the app's, then the grid's. */
  readonly items: readonly (readonly MenuItem[])[];
  readonly anchor: MenuAnchor;
}

/** The menu of a data cell (#278): where it is open, its items, and how it closes. */
export class CellMenuState<T> implements KeyHandler, MenuStatus {
  readonly open = signal<OpenCellMenu | null>(null);

  /** The row, the column or the range of the open menu is gone, or the grid turned into cards. */
  readonly isStale = computed(() => {
    const open = this.open();
    if (open === null) {
      return false;
    }
    const isOfRow = open.columnId === null;
    const hasColumn =
      isOfRow || this.port.columnModel.resolved().some(({ id }) => id === open.columnId);
    const hasRange = !open.isOnRange || this.port.selection.rect() !== null;
    const row = this.port.keys().indexOf(open.rowKey);
    // A row that became one cell has none of its own (#288).
    const hasCell = row >= 0 && (!open.isOnRow || this.port.rowAt(row) !== null);
    return !hasColumn || !hasRange || !hasCell || (!isOfRow && !this.port.isTable());
  });

  readonly anchor = (): MenuAnchor | null => this.open()?.anchor ?? null;

  private opened = 0;

  constructor(private readonly port: CellMenuPort<T>) {}

  /** Shift+F10 or ContextMenu on a data cell. */
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome {
    if (!isContextMenuKey(event)) {
      return 'pass';
    }
    // A held key opens it once; its repeats must not open the browser's.
    if (!event.repeat && !this.openAt(cell, null)) {
      return 'pass';
    }
    event.preventDefault();
    return 'stop';
  }

  /**
   * Opens the menu of a data cell at `point`, or under the cell; `false` when it has none. The cell
   * becomes the active one, but in a range, which stays as it is with its active cell. The number of
   * a row opens that of the row, marked (#883, D8).
   */
  openAt(cell: HTMLElement, point: Box | null): boolean {
    const pressed = this.placeOfCell(cell);
    if (pressed === null) {
      return false;
    }
    const isOfRow = this.isOnlyOfRow(pressed.column);
    const isNumber = this.port.rowMarks.isNumber(pressed.column);
    // It would have nothing, and a press that opens nothing must not mark the row.
    if (isNumber && !isOfRow && this.port.cellMenu() === false) {
      return false;
    }
    const place = this.port.rowMarks.cellForMenu(pressed);
    // By key it is that of the range, which may end on a cell that is not marked (#288, D7).
    const isOnRange = !isOfRow && (this.isMarked(place) || (point === null && this.hasRange()));
    const appItems = isOfRow ? [] : this.appItemsFor(place, isOnRange);
    const subject = {
      cell: place,
      source: (isOnRange && this.port.selection.rect()) || rectBetween(place, place),
      isWholeRow: isNumber,
      isByPress: point !== null,
    };
    const items = [
      appMenuItems(appItems),
      // An empty list for those left out: an item is found by the place of its list.
      ...this.port.commands.map((commands) =>
        this.offers(commands, isOfRow) ? commands.menuItems(subject) : [],
      ),
    ];
    if (items.every((part) => part.length === 0)) {
      return false;
    }
    const box = point ?? cell.getBoundingClientRect();
    if (!isOnRange) {
      this.activate(place);
    }
    this.port.cellTooltip.hideTooltip();
    this.open.set({
      id: `cell-${++this.opened}`,
      rowKey: this.port.keys()[place.row],
      columnId: isOfRow ? null : this.port.columnModel.resolved()[place.column].id,
      isOnRange,
      isOnRow: this.port.rowAt(place.row) !== null,
      appItems,
      items,
      // A cell may be drawn out of view, where the menu must not be.
      anchor: { box: boxInside(box, this.port.host.getBoundingClientRect()), toggle: null },
    });
    return true;
  }

  /** Focus that is on the cell keeps its column, maybe a covered one (#288, D7). */
  private activate(place: CellPlace): void {
    const row = rowOf('data', place.row, this.port.counts());
    const active = this.port.focus.active();
    const isOnCell =
      active?.kind === 'cell' &&
      active.row === row &&
      isInSpan(this.port.spanAt(row, place.column), active.column);
    const column = isOnCell ? active.column : place.column;
    this.port.focus.activate({ row, column }, { reveal: null });
  }

  isOpen(): boolean {
    return this.open() !== null;
  }

  close(): void {
    this.open.set(null);
  }

  /** Closes the menu and, when focus is in it, gives focus back to the active cell. */
  closeMenu(): void {
    const menu = this.port.menuElement()?.nativeElement as HTMLElement | undefined;
    if (this.isOpen() && menu?.contains(focusedFrom(menu))) {
      const cell = this.port.focus.focusTarget();
      if (cell) {
        cell.focus({ preventScroll: true });
      } else {
        this.port.focus.reclaim();
      }
    }
    this.close();
  }

  /** The items see the menu closed and focus back in the grid. */
  runMenuItem({ contributor, id }: MenuChoice): void {
    const open = this.open();
    this.closeMenu();
    if (open === null) {
      return;
    }
    if (contributor === APP) {
      open.appItems.find(({ label }) => label === id)?.run();
      return;
    }
    const cell = {
      row: this.port.keys().indexOf(open.rowKey),
      column: this.port.columnModel.resolved().findIndex((column) => column.id === open.columnId),
    };
    this.port.commands[contributor - 1].runMenuItem(id, cell);
  }

  private placeOfCell(cell: HTMLElement): CellPlace | null {
    const isCell = cell.dataset['wjGridCell'] !== undefined;
    if (!isCell || isInFullWidthRow(cell)) {
      return null;
    }
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    return place.section === 'data'
      ? { row: place.index, column: Number(cell.dataset['col']) }
      : null;
  }

  /** Without `cellMenu` a cell has only what is about its note. */
  private offers(commands: CellMenuCommands, isOfRow: boolean): boolean {
    if (isOfRow) {
      return commands === this.port.rowCommands;
    }
    return this.port.cellMenu() !== false || commands === this.port.noteCommands;
  }

  /** In a card, and on a handle without a menu of the cells, the items are those of the row. */
  private isOnlyOfRow(column: number): boolean {
    return !this.port.isTable() || (this.port.cellMenu() === false && this.port.isHandle(column));
  }

  private appItemsFor(place: CellPlace, isOnRange: boolean): readonly WjGridMenuItem[] {
    const cellMenu = this.port.cellMenu();
    const row = this.port.rowAt(place.row);
    if (typeof cellMenu !== 'function' || row === null) {
      return [];
    }
    return cellMenu({
      row,
      columnId: this.port.columnModel.resolved()[place.column].id,
      range: isOnRange ? this.port.selection.range() : null,
    });
  }

  private hasRange(): boolean {
    return this.port.selection.rect() !== null;
  }

  private isMarked(place: CellPlace): boolean {
    const rect = this.port.selection.rect();
    return rect !== null && edgesAt(rect, place.row, place.column) !== null;
  }
}
