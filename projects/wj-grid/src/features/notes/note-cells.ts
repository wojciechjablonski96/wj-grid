import type { CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { NoteCell, NotesPort } from '../../core/contracts/notes-port';
import { edgesAt } from '../../core/logic/cell-range';
import { cellName } from '../../core/logic/cell-validation';
import { isControlColumn } from '../../core/logic/control-columns';
import { hasCtrlMetaOrAlt } from '../../core/logic/key-modifiers';
import type { WjGridNotePlace } from '../../core/model/wj-grid-note';

/* Which cells of a grid can have a note (#892, D3), and what they are called. */

/** The place of a note on `cell`; `null` for a cell that has none. */
export function placeOf(port: NotesPort, cell: NoteCell | null): WjGridNotePlace | null {
  // A pinned row may have the key of a data row.
  return cell?.section === 'data' && !isControlColumn(cell.column.source)
    ? { rowKey: port.rowKey(cell.row), columnId: cell.column.id }
    : null;
}

/** By the rule of "Edit": a range may end on a cell that is not marked (#288, D8). */
export function placeOfMenu(port: NotesPort, subject: CellMenuSubject): WjGridNotePlace | null {
  const { cell, source, isWholeRow } = subject;
  const isMarked = !isWholeRow && edgesAt(source, cell.row, cell.column) !== null;
  return isMarked ? placeOf(port, port.cellAt(cell)) : null;
}

/** Shift+F2 (D7). */
export function isNoteKey(event: KeyboardEvent): boolean {
  return event.key === 'F2' && event.shiftKey && !hasCtrlMetaOrAlt(event);
}

/** The name of a cell, for the title of the dialog; `null` for one that has no notes. */
export function nameOf(port: NotesPort, { rowKey, columnId }: WjGridNotePlace): string | null {
  const column = port.allColumns().find(({ id }) => id === columnId);
  const row = port.rows().find((other) => port.rowKey(other) === rowKey);
  const isCell = column && row !== undefined && !isControlColumn(column.source);
  return isCell && !port.isFullWidth(row) ? cellName(port.allColumns(), column, row) : null;
}
