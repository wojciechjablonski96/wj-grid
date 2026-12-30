import type { CellPlace, CellRect } from '../logic/cell-range';
import type { MenuItem } from './menu-contributor';

/** What a menu is about to open on. */
export interface CellMenuSubject {
  readonly cell: CellPlace;
  /** The marked cells, when `cell` is one of them or the end of their range, else `cell` alone. */
  readonly source: CellRect;
  /** `cell` stands for its row: the menu opened on the number of it (#883, D8). */
  readonly isWholeRow: boolean;
  /** By a click or a finger, not by a key. */
  readonly isByPress: boolean;
}

/** The grid's own items in the menu of a cell (#278, D6). */
export interface CellMenuCommands {
  menuItems(subject: CellMenuSubject): readonly MenuItem[];
  /** Runs an item on `cell`, where it is now; the menu is closed, and focus is on the active cell. */
  runMenuItem(id: string, cell: CellPlace): void;
}
