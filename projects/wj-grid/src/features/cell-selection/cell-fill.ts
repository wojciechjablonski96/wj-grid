import { computed, signal } from '@angular/core';
import type { CellFillPort } from '../../core/contracts/cell-fill-port';
import type { CellPage } from '../../core/contracts/cell-selection-port';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import { fillChanges, mayBeEditable } from '../../core/logic/cell-fill';
import { type CellPlace, type CellRect, edgesAt, isSameRect } from '../../core/logic/cell-range';
import { isCtrlOrMeta, isLetterKey } from '../../core/logic/key-modifiers';
import { rowOf } from '../../core/logic/row-sections';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { CellDrag } from './cell-drag';

/**
 * Repeating values over the rows below (#276, D10): the handle at the corner of the marked cells, and
 * Ctrl+D. It works out the new values and tells the app, which writes them.
 */
export class CellFill<T> extends CellDrag<CellFillPort<T>> {
  /** Values are not written by accident. */
  protected readonly outcomeWhenLost = 'cancel';

  /** What the drag fills from, and what its places count by. */
  private from: { readonly source: CellRect; readonly page: CellPage } | null = null;

  /** The last press of Ctrl+D filled. */
  private isKeyTaken = false;

  /** The rows a release would fill. */
  private readonly target = signal<CellRect | null>(null);

  /** The cell that draws the handle: the bottom end corner, with a row below it to fill. */
  private readonly corner = computed<CellPlace | null>(() => {
    if (!this.port.isOn() || this.port.dragScrolls()) {
      return null;
    }
    const source = this.port.selection.source();
    const canFill =
      source !== null &&
      source.lastRow < this.port.counts().data - 1 &&
      this.rowsIn(source).length > 0 &&
      this.editableColumns(source).length > 0;
    if (!canFill) {
      return null;
    }
    const corner = { row: source.lastRow, column: source.lastColumn };
    const cell = this.port.selection.drawnPlace(corner);
    // The cell there may start before the marked ones, and is not marked then (#288, D8).
    return cell.column >= source.firstColumn ? cell : null;
  });

  /** Whether the cell at a logical row draws the handle. */
  hasHandle(row: number, column: number): boolean {
    const corner = this.corner();
    return corner !== null && corner.column === column && corner.row === this.dataRow(row);
  }

  /** The edges of the rows to fill a cell is on; `null` outside them. */
  targetEdges(row: number, column: number, lastColumn = column): string | null {
    const target = this.target();
    return target && edgesAt(target, this.dataRow(row), column, lastColumn);
  }

  /** Ctrl+D (Cmd+D); during a drag every key is the drag's. */
  override onKey(event: KeyboardEvent): KeyOutcome {
    if (this.dragging()) {
      return super.onKey(event);
    }
    if (!this.port.isOn() || !isFillKey(event)) {
      return 'pass';
    }
    // A held key stays taken: the answer of the app may have ended the range.
    if (!event.repeat) {
      this.isKeyTaken = this.fillDown();
    }
    if (!this.isKeyTaken) {
      return 'pass';
    }
    event.preventDefault();
    return 'stop';
  }

  /** Repeats the first row of the range over its others; `false` when it cannot. */
  fillDown(): boolean {
    const source = this.port.selection.source();
    const canFill = source !== null && this.canFillDown(source);
    if (canFill) {
      const [first, ...others] = this.rowsIn(source);
      this.fill([first], others, source);
    }
    return canFill;
  }

  /** Whether `source` has a row to repeat and others to fill, and a column to write. */
  canFillDown(source: CellRect): boolean {
    return this.rowsIn(source).length > 1 && this.editableColumns(source).length > 0;
  }

  onPointerDown(event: PointerEvent): void {
    this.stop();
    const source = this.port.selection.source();
    if (source && this.isMainPress(event)) {
      this.from = { source, page: this.port.selection.page() };
      this.watchFrom(event, { row: source.lastRow, column: source.lastColumn });
    }
  }

  /** The range stays, and focus is where Escape is heard. */
  onMouseDown(event: MouseEvent): void {
    event.preventDefault();
    if (!this.port.focus.holds()) {
      this.port.focus.focusTarget()?.focus({ preventScroll: true });
    }
  }

  protected isValid(): boolean {
    const source = this.port.selection.source();
    return (
      this.from !== null &&
      source !== null &&
      isSameRect(source, this.from.source) &&
      this.port.selection.page() === this.from.page
    );
  }

  protected isDragTo(): boolean {
    return true;
  }

  protected beginAt(): CellPlace {
    const { source } = this.from!;
    return { row: source.lastRow, column: source.lastColumn };
  }

  protected follow(cell: CellPlace): void {
    const { source } = this.from!;
    if (cell.row === (this.target()?.lastRow ?? source.lastRow)) {
      return;
    }
    const isBelow = cell.row > source.lastRow;
    this.target.set(
      isBelow ? { ...source, firstRow: source.lastRow + 1, lastRow: cell.row } : null,
    );
  }

  protected finish(how: 'commit' | 'cancel'): void {
    const target = this.target();
    this.target.set(null);
    // A row may have gone since the last frame.
    if (how === 'commit' && target && this.isValid()) {
      const { source } = this.from!;
      this.port.selection.select(
        { row: source.firstRow, column: source.firstColumn },
        { row: target.lastRow, column: source.lastColumn },
      );
      this.fill(this.rowsIn(source), this.rowsIn(target), source);
    }
  }

  protected abandon(): void {
    this.target.set(null);
  }

  /** The rows with cells of a rectangle: a group row is neither filled nor repeated (#285, D11). */
  private rowsIn(rect: CellRect): readonly T[] {
    return this.port.rowsWithCells(this.port.items().slice(rect.firstRow, rect.lastRow + 1));
  }

  private fill(sources: readonly T[], targets: readonly T[], rect: CellRect): void {
    const limits = {
      mayRead: (row: T, columnId: string) => !this.port.isCovered(row, columnId),
      mayWrite: (row: T, columnId: string) => this.port.mayWrite(row, columnId),
    };
    const { changes, refused } = fillChanges(
      sources,
      targets,
      this.editableColumns(rect),
      limits,
      this.port.formulas,
    );
    if (changes.length > 0) {
      this.port.emit({ source: 'fill', changes });
    }
    this.port.announcer.announce(this.port.intl.texts().cellsFilled(changes.length, refused));
  }

  private editableColumns(rect: CellRect): readonly WjGridResolvedColumn<T>[] {
    return this.port.columnModel
      .resolved()
      .slice(rect.firstColumn, rect.lastColumn + 1)
      .filter((column) => mayBeEditable(column.source));
  }

  private dataRow(row: number): number {
    return row - rowOf('data', 0, this.port.counts());
  }
}

function isFillKey(event: KeyboardEvent): boolean {
  return isCtrlOrMeta(event) && !event.shiftKey && !event.altKey && isLetterKey(event, 'd');
}
