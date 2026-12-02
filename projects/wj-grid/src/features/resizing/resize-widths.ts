import { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { clampWidth, measureFit, pointerWidth } from '../../core/logic/resize-width';
import { clamp } from '../../core/logic/clamp';
import type { ResizingPort } from '../../core/contracts/resizing-port';

/**
 * When a width change is announced: at once, or after the focus move that follows it, which a
 * screen reader reads first.
 */
export type AnnounceTiming = 'now' | 'after-focus-move';

/**
 * The width operations the press, resize mode and the menu share: reading, measuring and
 * announcing widths. Holds no gesture state.
 */
export class ResizeWidths<T> {
  constructor(private readonly port: ResizingPort<T>) {}

  /** The resolved column with this id, or undefined when it is not shown. */
  columnOf(columnId: string): WjGridResolvedColumn<T> | undefined {
    return this.port.columnModel.resolved().find((candidate) => candidate.id === columnId);
  }

  /** A column's width now, in rem: its resized width, else its solved one, clamped. */
  currentWidth(column: WjGridResolvedColumn<T>): number {
    const { columnModel } = this.port;
    const resized = columnModel.resizedWidth(column);
    if (resized !== null) {
      return resized;
    }
    const solved = columnModel.solvedWidths()[columnModel.resolved().indexOf(column)] ?? 0;
    return clampWidth(solved, column.bounds);
  }

  /**
   * The width that shows a column's header and rendered cells whole: measured, rounded up,
   * then clamped to the bounds. Rows outside the rendered range are not measured.
   */
  fitWidth(column: WjGridResolvedColumn<T>): number | null {
    const index = this.port.columnModel.resolved().indexOf(column);
    const header = index < 0 ? null : this.port.cellAt(0, index);
    if (!header) {
      return null;
    }
    const cells = Array.from(
      this.port.host.querySelectorAll<HTMLElement>(`[data-wj-grid-cell][data-col="${index}"]`),
    ).filter((cell) => cell !== header && cell.closest('wj-grid') === this.port.host);
    const width = measureFit(header, cells, this.port.rootFontSize());
    return clamp(width, column.bounds.min, column.bounds.max);
  }

  /** The width that puts a column's trailing edge at `clientX`, or null if it is not shown. */
  widthAt(columnId: string, clientX: number): number | null {
    const column = this.columnOf(columnId);
    const header = this.port.headerCellOf(columnId);
    if (!column || !header) {
      return null;
    }
    return pointerWidth(
      clientX,
      header.getBoundingClientRect(),
      this.port.isRtl(),
      this.port.rootFontSize(),
      column.bounds,
    );
  }

  /** A width as a fraction of the grid's visible width, for the announcements. */
  share(rem: number): number {
    const width = this.port.host.clientWidth;
    return width > 0 ? (rem * this.port.rootFontSize()) / width : 0;
  }

  /** Announces a text at once, or after the focus move that follows. */
  say(text: () => string, timing: AnnounceTiming): void {
    if (timing === 'after-focus-move') {
      this.port.announcer.announceLater(text);
    } else {
      this.port.announcer.announce(text());
    }
  }
}
