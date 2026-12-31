import type { CellClearPort } from '../../core/contracts/cell-clear-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { canBeCleared, clearChanges } from '../../core/logic/cell-clear';
import { mayBeEditable } from '../../core/logic/cell-fill';
import { appRowsOf } from '../../core/logic/group-rows';
import { hasAnyModifier } from '../../core/logic/key-modifiers';

/** Delete and Backspace empty the marked cells, or the active one (#281, D3). */
export class CellClear<T> implements KeyHandler {
  constructor(private readonly port: CellClearPort<T>) {}

  onKey(event: KeyboardEvent): KeyOutcome {
    const isClearKey = event.key === 'Delete' || event.key === 'Backspace';
    const source = this.port.selection.source();
    if (!isClearKey || hasAnyModifier(event) || !this.port.isOn() || !source) {
      return 'pass';
    }
    const rows = appRowsOf(this.port.items().slice(source.firstRow, source.lastRow + 1));
    const columns = this.port.columnModel
      .resolved()
      .slice(source.firstColumn, source.lastColumn + 1)
      .filter((column) => mayBeEditable(column.source) && canBeCleared(column, rows));
    if (columns.length === 0) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      const { changes, refused } = clearChanges(rows, columns, (row, columnId) =>
        this.port.mayWrite(row, columnId),
      );
      if (changes.length > 0) {
        this.port.emit({ source: 'clear', changes });
      }
      this.port.announcer.announce(this.port.intl.texts().cellsEmptied(changes.length, refused));
    }
    return 'stop';
  }
}
