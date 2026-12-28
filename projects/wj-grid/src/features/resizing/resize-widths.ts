import { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { clampWidth, measureFit, pointerWidth } from '../../core/logic/resize-width';
import { clamp } from '../../core/logic/clamp';
import { distributeWidth, groupBounds } from '../../core/logic/group-widths';
import type { HeaderTarget } from '../../core/logic/header-target';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import { ResizeSubject, columnSubject } from './resize-subject';

/**
 * When a width change is announced: at once, or after the focus move that follows it, which a
 * screen reader reads first.
 */
export type AnnounceTiming = 'now' | 'after-focus-move';

/** The left and right of a header cell in the window, in pixels, and the one a resize moves. */
export interface CellEdges {
  readonly left: number;
  readonly right: number;
  /** Whether the left edge moves and the right one stays: from right to left, or stuck to the end. */
  readonly growsLeft: boolean;
}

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
    ).filter(
      // A cell over several columns has the width of them all (#288, D6).
      (cell) =>
        cell !== header &&
        cell.closest('wj-grid') === this.port.host &&
        !cell.hasAttribute('aria-colspan'),
    );
    const width = measureFit(header, cells, this.port.rootFontSize());
    return clamp(width, column.bounds.min, column.bounds.max);
  }

  /**
   * The resizable shown columns of a group fragment, read now (#448, D4), or null when the
   * fragment is no longer in the header plan or has no resizable column.
   */
  groupSubject(key: string): ResizeSubject | null {
    const { columnModel } = this.port;
    const cell = columnModel
      .headerPlan()
      .groupRows.flat()
      .find((item) => item.kind === 'group' && item.key === key);
    if (cell?.kind !== 'group') {
      return null;
    }
    const spanned = columnModel.resolved().slice(cell.firstColumn, cell.firstColumn + cell.span);
    const resizable = spanned.filter((column) => column.source.resizable);
    if (resizable.length === 0) {
      return null;
    }
    const children = resizable.map((column) => ({
      id: column.id,
      width: this.currentWidth(column),
      bounds: column.bounds,
    }));
    const fixed = spanned
      .filter((column) => !column.source.resizable)
      .reduce((total, column) => total + this.currentWidth(column), 0);
    return {
      target: { kind: 'group', key, groupId: cell.groupId, originColumnId: spanned[0].id },
      header: cell.header,
      original: children.reduce((total, child) => total + child.width, fixed),
      bounds: groupBounds(children, fixed),
      children,
      fixed,
    };
  }

  /** A column's resize, from its width now. */
  currentSubject(column: WjGridResolvedColumn<T>): ResizeSubject {
    return columnSubject(column, this.currentWidth(column));
  }

  /** The header cell of a column, or the group cell of a fragment. */
  cellOf(target: HeaderTarget): HTMLElement | null {
    return target.kind === 'column'
      ? this.port.headerCellOf(target.columnId)
      : this.port.groupCellAt(target.groupId, target.originColumnId);
  }

  /** Where the subject's header cell sits now, or null if it is not shown. */
  edgesOf(subject: ResizeSubject): CellEdges | null {
    const cell = this.cellOf(subject.target);
    if (!cell) {
      return null;
    }
    const { left, right } = cell.getBoundingClientRect();
    return { left, right, growsLeft: this.growsLeft(subject) };
  }

  /** Whether the left edge moves: a column stuck to the end keeps its outer edge (#718). */
  growsLeft(subject: ResizeSubject): boolean {
    const sticksToEnd =
      this.port.columnModel.pinLayout().side.get(subject.children[0].id) === 'end';
    return this.port.isRtl() !== sticksToEnd;
  }

  /** Whether the subject's cell is stuck to a side, and so stays put when the grid scrolls. */
  isStuck(subject: ResizeSubject): boolean {
    return this.port.columnModel.pinLayout().side.has(subject.children[0].id);
  }

  /** The width from the cell's edge that stays, as given, to `clientX`. */
  widthAt(subject: ResizeSubject, edges: CellEdges, clientX: number): number {
    return pointerWidth(clientX, edges, edges.growsLeft, this.port.rootFontSize(), subject.bounds);
  }

  /**
   * The children's widths that give the subject `width`: the column's own, or the group width
   * less its fixed columns, shared from the widths the resize began with (D3).
   */
  draftWidths(subject: ResizeSubject, width: number): Readonly<Record<string, number>> {
    return subject.target.kind === 'column'
      ? { [subject.target.columnId]: width }
      : distributeWidth(subject.children, width - subject.fixed);
  }

  /**
   * Each child's fit width (D7); a child that cannot be measured keeps its width. Null when no
   * child can be measured.
   */
  fitWidths(subject: ResizeSubject): Readonly<Record<string, number>> | null {
    let measured = false;
    const widths = subject.children.map((child) => {
      const column = this.columnOf(child.id);
      const fit = column ? this.fitWidth(column) : null;
      measured ||= fit !== null;
      return [child.id, fit ?? child.width] as const;
    });
    return measured ? Object.fromEntries(widths) : null;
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
