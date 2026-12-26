import type { PointedRow, RowDragPort } from '../../core/contracts/row-drag-port';
import { isOnRowHandle } from '../../core/logic/grid-widgets';
import { PointerDrag } from '../../core/services/pointer-drag';

/** Dragging rows by their handle, with any pointer (#289, D8). `RowMoving` holds what moves. */
export class RowDrag extends PointerDrag<PointedRow, RowDragPort> {
  /** Rows are not moved by accident. */
  protected readonly outcomeWhenLost = 'cancel';

  /** The pressed row, by its key too: rows may come above it before the drag starts. */
  private pressed: { readonly row: number; readonly key: unknown } | null = null;

  /** A press that may become a drag. */
  onPointerDown(event: PointerEvent, cell: HTMLElement | null): void {
    if (this.dragging()) {
      return;
    }
    this.stop();
    const isPress = cell !== null && isOnRowHandle(event.target) && this.isMainPress(event);
    const row = isPress ? this.port.moving.dataRowOf(cell) : null;
    if (row !== null && this.port.moving.canDrag(row)) {
      this.pressed = { row, key: this.port.keyAt(row) };
      this.watch(event);
    }
  }

  /** Also when what takes over asks to commit: rows are not moved by accident. */
  override end(): void {
    if (this.dragging()) {
      this.stop();
      this.port.moving.drop();
    }
  }

  protected isValid(): boolean {
    const { pressed, port } = this;
    return this.dragging()
      ? port.moving.isHeld()
      : pressed !== null &&
          port.keyAt(pressed.row) === pressed.key &&
          port.moving.canDrag(pressed.row);
  }

  protected targetAt(_x: number, y: number): PointedRow | null {
    return this.port.rows.nearestRow(y);
  }

  protected scrollAt(_x: number, y: number, elapsedMs: number): void {
    this.port.rows.scrollAtTopOrBottom(y, elapsedMs);
  }

  protected isDragTo(): boolean {
    return true;
  }

  protected begin(): void {
    this.port.moving.takeUp(this.pressed!.row);
  }

  /** The open detail of a row counts as after it. */
  protected follow({ row, offset }: PointedRow): void {
    const isUpper = offset < this.port.heightOf(row) / 2;
    this.port.moving.placeOnSide(row, isUpper ? 'upper' : 'lower');
  }

  protected finish(how: 'commit' | 'cancel'): void {
    this.port.moving.letGo(how);
  }

  protected abandon(): void {
    // `RowMoving` gave the rows up itself, and said so.
  }
}
