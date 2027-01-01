import { signal } from '@angular/core';
import type { PointedRow, RowDragPort, ViewportPoint } from '../../core/contracts/row-drag-port';
import { isOnRowHandle } from '../../core/logic/grid-widgets';
import type { ExchangeGrid } from '../../core/services/row-exchanges';
import { PointerDrag } from '../../core/services/pointer-drag';
import { RowGlide } from './row-glide';
import { RowLift } from './row-lift';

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
    /** How far below the top of the row, in px. */
    readonly grab: number;
  } | null = null;

  private readonly pointer = signal<ViewportPoint>(
    { x: 0, y: 0 },
    { equal: (a, b) => a.x === b.x && a.y === b.y },
  );

  /** Where the pointer of a drag is; a frame in which it stands still changes nothing. */
  readonly point = this.pointer.asReadonly();

  private readonly lift: RowLift;
  private readonly glide: RowGlide;

  constructor(port: RowDragPort) {
    super(port);
    this.lift = new RowLift(port);
    this.glide = new RowGlide(port, this.lift);
  }

  /** A press that may become a drag. */
  onPointerDown(event: PointerEvent, cell: HTMLElement | null): void {
    if (this.dragging()) {
      return;
    }
    this.stop();
    const isPress = cell !== null && isOnRowHandle(event.target) && this.isMainPress(event);
    const row = isPress ? this.port.moving.dataRowOf(cell) : null;
    if (row !== null && this.port.moving.canDrag(row)) {
      const key = this.port.keyAt(row);
      this.pressed = { row, key, x: event.clientX, grab: event.clientY - this.topOf(key) };
      this.watch(event);
    }
  }

  /** Also when what takes over asks to commit: rows are not moved by accident. */
  override end(): void {
    if (this.dragging()) {
      this.stop();
      this.glide.cancel();
      this.port.moving.drop();
    }
  }

  override destroy(): void {
    super.destroy();
    this.glide.cancel();
  }

  /** After a render, which can draw the held row again or give it another place. */
  showLifted(): void {
    this.lift.refresh();
  }

  /** The viewport y of a row. */
  private topOf(key: unknown): number {
    const { drawnRows, rootFontSize } = this.port;
    return (drawnRows.dataTop() ?? 0) + (drawnRows.placeOf(key)?.top ?? 0) * rootFontSize();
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
    // The rows of the drag before are at their places: this one starts from there.
    this.glide.cancel();
    this.port.moving.takeUp(this.pressed!.row);
  }

  /** The open detail of a row counts as after it. */
  protected follow(target: DragTarget, { x, y }: ViewportPoint): void {
    this.pointer.set({ x, y });
    this.showHeld(target !== OUTSIDE && !('grid' in target));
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

  /** Under the pointer in this grid; elsewhere it is at its place (#947, D6). */
  private showHeld(isInGrid: boolean): void {
    const { key, grab } = this.pressed!;
    if (!this.port.moving.isHeld()) {
      return;
    }
    if (isInGrid) {
      this.glide.stop();
      this.lift.place({ key, grab, y: this.pointer().y });
    } else if (this.lift.isUp()) {
      this.glide.sendHome(key);
    }
  }

  protected finish(how: 'commit' | 'cancel'): void {
    this.glide.settle(this.pressed!.key, () => this.port.moving.letGo(how));
  }

  protected abandon(): void {
    // `RowMoving` gave the rows up itself, and said so.
    this.glide.cancel();
  }
}
