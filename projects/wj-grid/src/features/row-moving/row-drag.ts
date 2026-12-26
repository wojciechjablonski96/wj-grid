import type { PointedRow, RowDragPort } from '../../core/contracts/row-drag-port';
import { isOnRowHandle } from '../../core/logic/grid-widgets';
import type { ExchangeGrid } from '../../core/services/row-exchanges';
import { PointerDrag } from '../../core/services/pointer-drag';

/** The row the pointer is on, and how far to the side it is from the press, in rem. */
interface DraggedTo extends PointedRow {
  readonly aside: number;
}

/** Another grid the pointer is on, at a height of the viewport. */
interface OverGrid {
  readonly grid: ExchangeGrid;
  readonly y: number;
}

/** The pointer is on no grid, though rows can go to another. */
const OUTSIDE = 'outside';

type DragTarget = DraggedTo | OverGrid | typeof OUTSIDE;

/** Dragging rows by their handle, with any pointer (#289, D8). `RowMoving` holds what moves. */
export class RowDrag extends PointerDrag<DragTarget, RowDragPort> {
  /** Rows are not moved by accident. */
  protected readonly outcomeWhenLost = 'cancel';

  /** The pressed row, by its key too: rows may come above it before the drag starts. */
  private pressed: {
    readonly row: number;
    readonly key: unknown;
    readonly x: number;
  } | null = null;

  /** A press that may become a drag. */
  onPointerDown(event: PointerEvent, cell: HTMLElement | null): void {
    if (this.dragging()) {
      return;
    }
    this.stop();
    const isPress = cell !== null && isOnRowHandle(event.target) && this.isMainPress(event);
    const row = isPress ? this.port.moving.dataRowOf(cell) : null;
    if (row !== null && this.port.moving.canDrag(row)) {
      this.pressed = { row, key: this.port.keyAt(row), x: event.clientX };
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

  protected targetAt(x: number, y: number): DragTarget | null {
    const grid = this.port.moving.gridAt(x, y);
    if (grid !== null) {
      return { grid, y };
    }
    if (this.port.moving.canGive() && !this.isOnHost(x, y)) {
      return OUTSIDE;
    }
    const pointed = this.port.rows.nearestRow(y);
    const right = (x - this.pressed!.x) / this.port.rootFontSize();
    return pointed && { ...pointed, aside: this.port.isRtl() ? -right : right };
  }

  /** Only the grid the pointer is on. */
  protected scrollAt(x: number, y: number, elapsedMs: number): void {
    const grid = this.port.moving.gridAt(x, y);
    if (grid === null) {
      this.port.rows.scrollAtTopOrBottom(y, elapsedMs);
    } else {
      grid.scrollAtEdge(y, elapsedMs);
    }
  }

  private isOnHost(x: number, y: number): boolean {
    const { left, right, top, bottom } = this.port.host.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  protected isDragTo(): boolean {
    return true;
  }

  protected begin(): void {
    this.port.moving.takeUp(this.pressed!.row);
  }

  /** The open detail of a row counts as after it. */
  protected follow(target: DragTarget): void {
    if (target === OUTSIDE) {
      this.port.moving.leaveGrids();
      return;
    }
    if ('grid' in target) {
      this.port.moving.offerTo(target.grid, target.y);
      return;
    }
    const { row, offset, aside } = target;
    this.port.moving.placeOn({ row, part: offset / this.port.heightOf(row), aside });
  }

  protected finish(how: 'commit' | 'cancel'): void {
    this.port.moving.letGo(how);
  }

  protected abandon(): void {
    // `RowMoving` gave the rows up itself, and said so.
  }
}
