import { computed, signal } from '@angular/core';
import type { CellErrorsPort } from '../../core/contracts/cell-errors-port';
import { isSameValue } from '../../core/logic/same-value';
import { cellName, errorOf } from '../../core/logic/cell-validation';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { WjGridCellChange } from '../../core/model/wj-grid-cells-change';

/** How long errors that come one after the other are gathered before they are said, in ms. */
const GATHER_DELAY = 300;

/** A cell the user changed, until its error is said. */
interface WatchedCell {
  /** The value the app was asked to write. */
  readonly sent: unknown;
  /** What was wrong with it when it was last looked at. */
  message: string | null;
  /** The message is about the change of the user. */
  isNew: boolean;
}

/** A watched cell where it is now. */
interface PlacedCell<T> {
  readonly cell: WatchedCell;
  readonly column: WjGridResolvedColumn<T>;
  readonly row: T;
  readonly key: unknown;
  readonly message: string | null;
}

/**
 * Says the errors that come to the cells the user changed, maybe later and from a server (#280,
 * D6). What is wrong with a cell is the app's to tell, with `cellError`.
 */
export class CellErrors<T> {
  /** By column id, then by row key. */
  private readonly watched = new Map<string, Map<unknown, WatchedCell>>();

  /** Tells `check` that there are other cells to look at. */
  private readonly watchedChanges = signal(0);

  /** Made only while cells are watched, and again when the rows change. */
  private readonly rowsByKey = computed(
    () => new Map(this.port.rows().map((row) => [this.port.rowKey(row), row])),
  );

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly port: CellErrorsPort<T>) {}

  /** The user changes these cells; called before the app hears of it. */
  watch(changes: readonly WjGridCellChange<T>[]): void {
    const columns = new Map(this.port.columns().map((column) => [column.id, column]));
    for (const { row, columnId, value } of changes) {
      const column = columns.get(columnId);
      if (column?.source.cellError) {
        const cells = this.watched.get(columnId) ?? new Map<unknown, WatchedCell>();
        const message = errorOf(column, row);
        cells.set(this.port.rowKey(row), { sent: value, message, isNew: false });
        this.watched.set(columnId, cells);
      }
    }
    this.watchedChanges.update((count) => count + 1);
  }

  /** Looks for errors that came; run by an effect of the grid, which their signals run again. */
  check(): void {
    this.watchedChanges();
    this.forgetGone();
    for (const { cell, column, row, message } of this.placed()) {
      const isAnswer = message !== cell.message || isSameValue(column.stored(row), cell.sent);
      cell.isNew = message !== null && (cell.isNew || isAnswer);
      cell.message = message;
      if (cell.isNew) {
        this.timer ??= setTimeout(() => this.say(), GATHER_DELAY);
      }
    }
  }

  stop(): void {
    clearTimeout(this.timer);
  }

  private say(): void {
    this.timer = undefined;
    const errors = this.placed().filter(({ cell, message }) => cell.isNew && message !== null);
    for (const { column, key } of errors) {
      this.watched.get(column.id)?.delete(key);
    }
    const texts = this.port.intl.texts();
    if (errors.length === 1) {
      const [{ column, row, message }] = errors;
      const name = cellName(this.port.columns(), column, row);
      this.port.announcer.announceAfterPending(texts.cellNotValid(name, message!));
    } else if (errors.length > 1) {
      this.port.announcer.announceAfterPending(texts.cellsNotValid(errors.length));
    }
  }

  /** A row that left `rows` takes its cells along: an error on it later is about something else. */
  private forgetGone(): void {
    for (const [columnId, cells] of this.watched) {
      for (const key of cells.keys()) {
        if (!this.rowsByKey().has(key)) {
          cells.delete(key);
        }
      }
      if (cells.size === 0) {
        this.watched.delete(columnId);
      }
    }
  }

  /** The watched cells whose row and column are still there, shown or not. */
  private placed(): readonly PlacedCell<T>[] {
    return this.port.columns().flatMap((column) =>
      [...(this.watched.get(column.id) ?? [])].flatMap(([key, cell]) => {
        const row = this.rowsByKey().get(key);
        return row === undefined
          ? []
          : [{ cell, column, row, key, message: this.shownError(column, row) }];
      }),
    );
  }

  /** What is wrong with a cell; nothing the user could see under another one (#288, D8). */
  private shownError(column: WjGridResolvedColumn<T>, row: T): string | null {
    return this.port.isCovered(row, column.id) ? null : errorOf(column, row);
  }
}
