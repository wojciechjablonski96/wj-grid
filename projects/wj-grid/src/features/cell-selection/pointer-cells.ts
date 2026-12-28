import type { PointerCellsPort } from '../../core/contracts/pointer-cells-port';
import type { PointerCellCommands } from '../../core/contracts/range-drag-port';
import type { PointedRow, PointerRowCommands } from '../../core/contracts/row-drag-port';
import type { CellPlace } from '../../core/logic/cell-range';
import { clamp } from '../../core/logic/clamp';
import { edgeScrollStep } from '../../core/logic/column-order';

/** The band along the inside of an edge where a drag scrolls the grid, in rem. */
const SCROLL_ZONE = 0.5;

/** The box in the viewport the scrolling cells show in, in px. */
interface ScrollingBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The data cell or row nearest a pointer, and the scroll at the edges (#276, D4). Cells are found from the
 * row offsets and the column widths: just after a scroll the DOM still has the old ones.
 */
export class PointerCells<T> implements PointerCellCommands, PointerRowCommands {
  constructor(private readonly port: PointerCellsPort<T>) {}

  nearest(x: number, y: number, anchor: CellPlace): CellPlace | null {
    const pointed = this.nearestRow(y);
    return pointed && { row: pointed.row, column: this.columnAt(x, anchor.column) };
  }

  nearestRow(y: number): PointedRow | null {
    const dataTop = this.port.dataTop();
    if (dataTop === null) {
      return null;
    }
    const box = this.scrollingBox();
    const top = (clamp(y, box.top, box.bottom - 1) - dataTop) / this.port.rootFontSize();
    const row = clamp(this.port.rowAt(Math.max(0, top)), 0, this.port.counts().data - 1);
    return { row, offset: top - this.port.offsetOf(row) };
  }

  scrollAtTopOrBottom(y: number, elapsedMs: number): void {
    const { top, bottom } = this.scrollingBox();
    const zone = SCROLL_ZONE * this.port.rootFontSize();
    const down = edgeScrollStep(y, top, bottom, zone, elapsedMs);
    if (down !== 0) {
      this.port.host.scrollTop += down;
    }
  }

  scrollAtEdge(x: number, y: number, anchor: CellPlace, elapsedMs: number): void {
    const { host } = this.port;
    const box = this.scrollingBox();
    const zone = SCROLL_ZONE * this.port.rootFontSize();
    const across = edgeScrollStep(x, box.left, box.right, zone, elapsedMs);
    this.scrollAtTopOrBottom(y, elapsedMs);
    if (across !== 0 && this.sideOf(anchor.column) !== this.sideTowards(across)) {
      host.scrollLeft += across;
    }
  }

  /**
   * The column at viewport x. Over the pinned columns of a side the anchor is not on, it is the last
   * scrolling one in view until the grid is scrolled to that end, so no unseen column is jumped.
   */
  private columnAt(x: number, anchor: number): number {
    const rem = this.port.rootFontSize();
    const { host } = this.port;
    const pins = this.port.columnModel.pinLayout();
    const widths = this.port.columnModel.solvedWidths();
    const width = host.clientWidth / rem;
    const total = widths.reduce((sum, one) => sum + one, 0);
    const scrolled = Math.abs(host.scrollLeft) / rem;
    const fromStart = clamp(this.fromStart(x) / rem, 0, width);
    const isOverStart = fromStart < pins.start;
    const isOverEnd = fromStart >= width - pins.end;
    if (total <= width) {
      // The columns pinned to the end are at the end of the grid: the space left is before them.
      const beforeEnd = Math.min(fromStart, total - pins.end - 1 / rem);
      return columnAtOffset(widths, isOverEnd ? total - (width - fromStart) : beforeEnd);
    }
    const anchorSide = this.sideOf(anchor);
    if (isOverStart && (anchorSide === 'start' || scrolled < 1 / rem)) {
      return columnAtOffset(widths, fromStart);
    }
    if (isOverEnd && (anchorSide === 'end' || scrolled + width > total - 1 / rem)) {
      return columnAtOffset(widths, total - (width - fromStart));
    }
    const inside = clamp(fromStart, pins.start, width - pins.end - 1 / rem);
    return columnAtOffset(widths, inside + scrolled);
  }

  /** The distance from the start edge of the grid, in px. */
  private fromStart(x: number): number {
    const { host } = this.port;
    const left = host.getBoundingClientRect().left + host.clientLeft;
    return this.port.isRtl() ? left + host.clientWidth - x : x - left;
  }

  private sideOf(column: number): 'start' | 'end' | undefined {
    const id = this.port.columnModel.resolved()[column]?.id;
    return this.port.columnModel.pinLayout().side.get(id);
  }

  private sideTowards(step: number): 'start' | 'end' {
    const isToLeft = step < 0;
    return isToLeft === this.port.isRtl() ? 'end' : 'start';
  }

  private scrollingBox(): ScrollingBox {
    const { host } = this.port;
    const rem = this.port.rootFontSize();
    const pins = this.port.columnModel.pinLayout();
    const rect = host.getBoundingClientRect();
    const left = rect.left + host.clientLeft;
    const top = rect.top + host.clientTop;
    const [atLeft, atRight] = this.port.isRtl() ? [pins.end, pins.start] : [pins.start, pins.end];
    return {
      left: left + atLeft * rem,
      right: left + host.clientWidth - atRight * rem,
      top: top + this.port.topBlockHeight() * rem,
      bottom: top + host.clientHeight - this.port.bottomBlockHeight() * rem,
    };
  }
}

/** The column at `offset` rem from the start of the content; the last one past the end. */
function columnAtOffset(widths: readonly number[], offset: number): number {
  let end = 0;
  const column = widths.findIndex((width) => {
    end += width;
    return offset < end;
  });
  return column < 0 ? widths.length - 1 : column;
}
