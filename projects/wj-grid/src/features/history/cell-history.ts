import { computed, signal } from '@angular/core';
import type { CellHistoryPort } from '../../core/contracts/cell-history-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { isEditableAt } from '../../core/logic/cell-fill';
import { isSameValue } from '../../core/logic/same-value';
import {
  type ModifierFlags,
  type PressedKey,
  isCtrlOrMeta,
  isLetterKey,
} from '../../core/logic/key-modifiers';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { rowOf } from '../../core/logic/row-sections';
import {
  NO_STEPS,
  type UndoCell,
  type UndoSteps,
  withLastRedone,
  withLastUndone,
  withStep,
} from '../../core/logic/undo-steps';
import type { WjGridCellChange, WjGridCellsChange } from '../../core/model/wj-grid-cells-change';

type Direction = 'undo' | 'redo';

/** A value the app was asked to write and has not yet. */
interface SentValue {
  readonly sent: unknown;
  /** What the cell had, which it has until the app writes. */
  readonly old: unknown;
}

/** A cell to write, found again among the rows and columns. */
interface FoundCell<T> {
  readonly cell: UndoCell;
  readonly column: WjGridResolvedColumn<T>;
  readonly row: T;
}

/**
 * Undo and redo of what the user changed in cells (#281, D2). It holds values, not rows, and asks
 * the app to write them, as every other change.
 */
export class CellHistory<T> implements KeyHandler {
  private readonly steps = signal<UndoSteps>(NO_STEPS);

  readonly canUndo = computed(() => this.port.isOn() && this.steps().done.length > 0);
  readonly canRedo = computed(() => this.port.isOn() && this.steps().undone.length > 0);

  /** By column id, then by row key. */
  private readonly sent = new Map<string, Map<unknown, SentValue>>();

  /** Tells `forgetWritten` that there are other values to wait for. */
  private readonly sentChanges = signal(0);

  /** Made only when a step is undone or a value is waited for, and again when the rows change. */
  private readonly rowsByKey = computed(
    () => new Map(this.port.rows().map((row) => [this.port.rowKey(row), row])),
  );

  private readonly columnsById = computed(
    () => new Map(this.port.columns().map((column) => [column.id, column])),
  );

  constructor(private readonly port: CellHistoryPort<T>) {}

  /** Ctrl+Z; Ctrl+Y or Ctrl+Shift+Z (Cmd on macOS). A held key goes on. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const direction = directionOf(event);
    if (direction === null || !this.port.isOn() || !this.port.hasKeys()) {
      return 'pass';
    }
    event.preventDefault();
    this.go(direction);
    return 'stop';
  }

  /** The user changes these cells; called before the app hears of it. */
  note({ source, changes }: WjGridCellsChange<T>): void {
    if (!this.port.isOn()) {
      // What was kept before no longer leads to what the cells have.
      this.clear();
      return;
    }
    if (source !== 'undo' && source !== 'redo') {
      const step = changes.map((change) => this.cellOf(change));
      this.steps.update((steps) => withStep(steps, step));
    }
    for (const { row, columnId, value } of changes) {
      const old = this.columnsById().get(columnId)?.stored(row);
      const values = this.sent.get(columnId) ?? new Map<unknown, SentValue>();
      values.set(this.port.rowKey(row), { sent: value, old });
      this.sent.set(columnId, values);
    }
    this.sentChanges.update((count) => count + 1);
  }

  /**
   * Stops waiting for cells whose value changed since; run by an effect of the grid. From then on
   * the value they have counts, also when it is the old one again.
   */
  forgetWritten(): void {
    this.sentChanges();
    for (const [columnId, values] of this.sent) {
      const column = this.columnsById().get(columnId);
      for (const [key, { old }] of values) {
        const row = this.rowsByKey().get(key);
        if (!column || row === undefined || !isSameValue(column.stored(row), old)) {
          values.delete(key);
        }
      }
      if (values.size === 0) {
        this.sent.delete(columnId);
      }
    }
  }

  undo(): void {
    this.go('undo');
  }

  redo(): void {
    this.go('redo');
  }

  clear(): void {
    this.steps.set(NO_STEPS);
    this.sent.clear();
  }

  private go(direction: Direction): void {
    const isUndo = direction === 'undo';
    const { done, undone } = this.steps();
    const step = (isUndo ? done : undone).at(-1);
    const texts = this.port.intl.texts();
    if (!step) {
      this.port.announcer.announce(isUndo ? texts.nothingToUndo : texts.nothingToRedo);
      return;
    }
    const found = step.flatMap((cell) => this.find(cell, isUndo ? cell.after : cell.before));
    const written = found.map(({ cell }) => cell);
    this.steps.update((steps) =>
      isUndo ? withLastUndone(steps, written) : withLastRedone(steps, written),
    );
    if (found.length > 0) {
      const changes = found.map(({ cell, column, row }) => ({
        row,
        columnId: column.id,
        value: isUndo ? cell.before : cell.after,
        previous: this.valueOf(column, row),
      }));
      this.show(found);
      this.port.emit({ source: direction, changes });
    }
    const left = step.length - found.length;
    this.port.announcer.announce(
      isUndo ? texts.cellsUndone(found.length, left) : texts.cellsRedone(found.length, left),
    );
  }

  /** The cell, when it still has the value the step left there and may be changed. */
  private find(cell: UndoCell, expected: unknown): FoundCell<T>[] {
    const column = this.columnsById().get(cell.columnId);
    const row = this.rowsByKey().get(cell.rowKey);
    if (!column || row === undefined || !isEditableAt(column.source, row)) {
      return [];
    }
    return isSameValue(this.valueOf(column, row), expected) ? [{ cell, column, row }] : [];
  }

  private cellOf({ row, columnId, value, previous }: WjGridCellChange<T>): UndoCell {
    const column = this.columnsById().get(columnId);
    const before = column ? this.valueOf(column, row) : previous;
    return { rowKey: this.port.rowKey(row), columnId, before, after: value };
  }

  /** What the row holds, or the value the app was asked to write there and has not yet. */
  private valueOf(column: WjGridResolvedColumn<T>, row: T): unknown {
    const value = column.stored(row);
    const waiting = this.sent.get(column.id)?.get(this.port.rowKey(row));
    return waiting && isSameValue(value, waiting.old) ? waiting.sent : value;
  }

  /** Makes the first of the cells that is shown the active one. */
  private show(found: readonly FoundCell<T>[]): void {
    const places = new Map<unknown, number>(this.port.items().map((row, index) => [row, index]));
    const columns = new Map(
      this.port.columnModel.resolved().map((column, index) => [column.id, index]),
    );
    const first = found.find(({ row, column }) => places.has(row) && columns.has(column.id));
    if (first) {
      const row = rowOf('data', places.get(first.row)!, this.port.counts());
      this.port.focus.activate(
        { row, column: columns.get(first.column.id)! },
        { reveal: 'nearest' },
      );
    }
  }
}

function directionOf(event: ModifierFlags & PressedKey): Direction | null {
  if (!isCtrlOrMeta(event) || event.altKey) {
    return null;
  }
  if (isLetterKey(event, 'z')) {
    return event.shiftKey ? 'redo' : 'undo';
  }
  return isLetterKey(event, 'y') && !event.shiftKey ? 'redo' : null;
}
