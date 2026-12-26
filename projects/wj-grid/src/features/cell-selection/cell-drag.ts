import type { CellDragPort } from '../../core/contracts/range-drag-port';
import type { CellPlace } from '../../core/logic/cell-range';
import { PointerDrag } from '../../core/services/pointer-drag';

/** What the drags of the mouse over cells share (#276, D4): the cell under the pointer. */
export abstract class CellDrag<P extends CellDragPort> extends PointerDrag<CellPlace, P> {
  /** Where the drag starts: its side of the pinned columns does not scroll sideways. */
  private origin: CellPlace = { row: 0, column: 0 };

  /** The drag starts; returns the cell it starts from. */
  protected abstract beginAt(): CellPlace;

  protected override isMainPress(event: PointerEvent): boolean {
    return event.pointerType === 'mouse' && super.isMainPress(event);
  }

  /** Follows a press on `cell`. */
  protected watchFrom(event: PointerEvent, cell: CellPlace): void {
    this.origin = cell;
    this.watch(event);
  }

  protected begin(): void {
    this.origin = this.beginAt();
  }

  protected targetAt(x: number, y: number): CellPlace | null {
    return this.port.cells.nearest(x, y, this.origin);
  }

  protected scrollAt(x: number, y: number, elapsedMs: number): void {
    this.port.cells.scrollAtEdge(x, y, this.origin, elapsedMs);
  }
}
